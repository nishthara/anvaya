# Building the screens

For whoever builds the website, and their coding agent. The backend for almost everything below exists and is tested. [FEATURES.md](FEATURES.md) says what doesn't.

## Start in five minutes

You need the Node version in `.nvmrc`, and no keys. AI answers are made up, so nothing costs money.

```sh
npm install
npm run dev:api   # one terminal: the backend, with its database in .data
npm run dev:web   # another: http://localhost:5173
```

Invitations and password resets are printed in the first terminal. Delete `.data` to start again. Use made-up families only.

## The oldest phones

We work from **iOS 15.4 and Chrome 108** on. Every iPhone that has iOS 15 can update to 15.8, and Chrome on Android updates itself. Building changes how things are written so that these phones understand them, with `build.target` in each design's `vite.config.ts`. It adds nothing that they lack: `list.toSorted()` stops the page there, and `[...list].sort()` doesn't. `tests/unit/older-phones.test.ts` looks for what is too new. A new design goes into its list.

## Asking the backend

```ts
import { createClient } from './api/client'

const call = createClient({ baseUrl: '/api' })
const circles = await call('seeCircles', {})
if (circles.ok) show(circles.data.items)
else if (circles.error === 'sign_in_required') openSignIn()
```

- Requests are called by name, such as `seeCircles` or `sendLetter`. The names, and what goes in and out, are typed from `shared/src/contract.ts`.
- The client adds the version, `/v1`. Every request, as a list you can browse, is in [openapi.json](openapi.json), and [API.md](API.md) has the rules.
- The client never throws. Without a connection the error is `offline`.
- Signing in sets a cookie that the page can't read. There is no token to keep.
- `sign_in_required` can come at any time. Send them to sign in, then back to where they were going. `web/src/navigation/open-page.ts` does this.
- `not_found` also means "not yours". Say one thing for both.

Every error code is in `shared/src/errors.ts`. Give each one plain words in `web/src/copy/`. `still_working` means that a recording is still being cleaned. The flows wait for that by themselves. Without them, ask again every few seconds, and say calmly that it is being made ready. `too_many_files` means that this person has sent as much as one may in a day, so keep the file and try again tomorrow. `storage_full` means that they have to delete something first. `method_not_allowed`, `body_too_big` and `json_needed` mean a mistake in the page itself, so the words for `internal` will do.

## Flows: the work behind a screen

`web/src/flows/` does everything about opening an account, starting a circle, inviting, joining, asking, answering, listening, a circle's page and sharing except the looks and the words. Any design can stand on it, and [`integrate-it`](#the-steps) can play any design that does.

1. Take a hook from `web/src/flows`: `useSignUp`, `useSignIn`, `useStartCircle`, `useInvite`, `useJoin`, `useHome`, `useCircle`, `useDeleteCircle`, `useDeletedCircles`, `useThing`, `useFile`, `useSounds`, `usePosting`, `useAsk`, `useGathering`, `useSide`, `useReplies`, `useReplying`, `useJustMe`, `useEverythingNew`, `useNewMemory`, `useMyVoice`, `useAloud`, `useProfile`, `useWaysIn`, `useChildren`, `useChild`, `useChildCircles`, `useParentRequests`, `useWhoseChild`, `useNewHere`, `useSomebodyNew`, `useMyTag`, `useSuggestedIn`, `useLettersOut`, `useAnswer`, `useTell`, `useListen`, `useReport`, `useReports`, `useBlocking`, `useDispute` or `useAdmin`. Each gives `[state, flow]`.
2. Show what `state.show` says, with a `switch`. TypeScript then tells you which state you forgot, and which facts each one has.
3. Every other change is a call on `flow`, such as `flow.record()` or `flow.send()`. None of them throws. What went wrong is in `state.trouble`, as a short name. Give each name its words in your copy file.
4. Call `flow.open()` to try again, and after signing in. Opening and closing with the screen happens by itself.
5. A flow keeps what it was made with. Give the screen a `key` when it shows another thread, circle or link.
6. `state.recorder` says how the recording is going, with the time left. It stops by itself, and a refused question keeps it.
7. `state.sound` says what plays: `mine`, `question`, `read_aloud`, `page`, or the id of a turn while listening. While it is `loading` with `gettingReady`, say calmly "The sound is being made ready. It plays by itself in a moment." The flow tries again by itself for about 2 minutes, and `quiet()` stops that. It is no mistake, and nothing is gone. At `tap_again`, the phone wants one more tap.
8. For Appa, `useSecret` takes the secret out of the address. At `kept`, his story is safe on his phone and goes by itself. That also happens when Arjun changes what he calls him just then, because the question is looked at again. At `being_checked`, say that the question comes in a moment: it opens by itself. `being_checked` is the same for opening the page: the link is good, so say to open it again in a moment. He can play it in every state where `mine` isn't null.
9. `lineAt(words.lines, sound.atMs)` is the caption being said now. Mark captions and `nextQuestion` as made by AI.
10. Put a [step name](#the-steps) on each thing that is tapped, filled in or seen.

For a circle's page:

- `useCircle` gives `timeline`, the last to arrive first. A question with all that belongs to it is one card, with `entry.gathering`: [A question gathers the family](#a-question-gathers-the-family). Show nothing for an `entry.kind` you don't know. Rather than numbered pages there is `more()`, while `more` isn't `none`.
- `pictureOnCard(entry)` is the first picture of a post for its card, and how many `others` there are. Ask for it with `useFile` only once the card is in sight, never while `savesData()`, and keep its place free so nothing jumps. The words on the card stay, also when it can't come. We make no small copies, so it is the original that loads.
- `isNew` stays until something was opened, or heard. `useThing` and `useGathering` say that by themselves, and an open timeline, circle or first page then looks again. Never show or hint to anybody that it was seen.
- `useCare(circleId)` is for "Look after this circle". `people` says for each one what the person looking `may` do: let them run it, no longer run it, or take them out. Whoever doesn't run it can only `leave()`. Ask before each with the words of `care`. Say `care.takeOut.ourChild` for each name in `ourChildren`, and never say to anybody else that there is a child. Say `care.leave.shelf` only while `hasChild`. While `isOnlyOne`, say `care.trouble.nobody_else_runs` instead of asking whether to leave. At `left`, lead them home.
- `useSayTo(threadId)` is for a word about a story that only one person hears: whoever told it, or whoever asked. `maySayTo` of each part says whom, or null. Name that person on the way in and on the button, and keep it away from adding a side, which everybody hears. While `hasJoined` is false, say before and after that they can hear it once they have joined, and with `mayInvite` offer to invite them.
- `useReplies(to, circleId)` is for what people say under a post, a letter or a memory, in one circle. Give each circle it is shared in a part of its own, with the circle's name while there is more than one: a reply is in that circle only. The oldest stand first. While `isSomebodyNew`, offer `showNew()` in a place that is kept free, so nothing moves under a finger, and never say how many. A line whose `reply` is null has gone: keep its height, and say something only when `by` tells that they did it themselves. After `useTakingDown` took one out, call `tookOut(id)`. At `not_found` show nothing at all. Draw what stands below only once every part has answered. A letter has replies once it has arrived for somebody. One to a single person doesn't say its circle, so ask in the circle they come from, or in each of theirs. Don't offer to reply to one where the other person isn't in that circle any more.
- `useReplying(to, circleId)` is for the page to say or write one, and to add photos, films and pages to it. Say in which `circle` it goes, and never who will see it: under some memories not everybody there does, and nobody is told. All that is in it goes together, so show all of it before `send()`, with `inMessage(state)`, and allow it while `isReadyToReply(state)`. At `sent`, lead them back to what they replied to.
- `useStoriesAloud(circleId)` has the stories of a page read by AI. `readableOf(part, members, me.id)` is what to give to `ask`, or null: then offer nothing. It costs money, so call `ask` only after a tap, never by yourself, and don't offer what is in `readings` already. Offer `ask(story, 'own')` only while `isMine` and `hasLent`. On each reading say all the time that AI made it, with the words of `aloud.made`. Have one button there from the start, and open the rest only after a tap on it, so that nothing moves under a finger when the answer comes. At `offline` or `failed`, the same button tries again with `open()`. While a recording's words are still coming, `soonReadableOf(part, members, me.id)` is `coming`: show the button already, and after a tap say "One moment…" where the choice will stand, switched off, so that nothing moves. But ask for nothing by yourself once they are there. At `never`, show it only if it was there before, and say that this story can't be read aloud. When `ask` is refused with `needs_my_yes`, whoever told it hasn't said yes to AI: say `aloud.here.trouble.needs_my_yes` with the way to their own page, where they can. Only the teller ever gets that. Anybody else gets `not_this_one`, so say nothing there that hints at why, nor that it depends on somebody's yes. Keep it quiet while the story itself plays, and the story while this does.
- `useShow(turnId, as)` has the puppets of a story. While `is` is `none`, say nothing about any. Whoever asked for the story chooses the scenes with `turn(n)` and then says yes with `approve()`, and nobody else can tell before that there are any. `playing` stands beside the story, with `sceneAt` for the one of the moment: say that AI made it, and that it is an early version. Offer `turnOff()` to whoever told the story while `mayEnd`, and say before that it is for good. On the page for a shelf, `to_look_at` means that nobody has looked at them yet.
- `useCircleSettings(circleId)` is for the same page, and only while `runsIt`: the open invitations, the name, and `keepChildrenOut`. Say `care.withoutChildren.text` and `care.withoutChildren.shelf` before they say yes to that one.
- `useRecovery()` is for "I have a recovery code", with the words of `comeBack`. While `canPasskey` is false, say that the code doesn't work on this phone, and ask for nothing. Until `isKnown`, which takes two seconds at most, show only that it is loading, so that nothing moves under a finger. At `recovery_code`, show the next code: that is the only time. At `maybe_back` the answer got lost, so never call the code wrong.
- `useCloseAccount()` closes the account of whoever is signed in. While `nobodyElseRuns` has names, say `closeAccount.nobodyElseRuns` with them and ask for nothing. Otherwise say all of `closeAccount.text` and `closeAccount.child`, ask for the password if they prove it by `password`, and call `closeAccount(password)`. At `not_known` the answer got lost: never say that nothing has been closed. Calling it again tells.
- `useStoryWords(turnId, circleId)` is for the written words of a story. `tap` plays just that word, and opens it in `tapped`. The first tap also asks which words are kept, so until then it shows `loading`: say after a tap that it is loading, or why it can't open. `at` is its place among all words: the lines of `words` have each once, in order. Mark those in `understanding.wordsWorthKeeping` quietly, and say that AI found what they mean. `spelledIn(word, spelling, language)` says how such a word sounds in other letters, with its `lang`, or null when there is nothing to add: show it below the word, never instead. Say who sees a word before `keep()`, and never who keeps it. `useOurWords(circleId)` has all that a circle keeps, with `play` and `quiet` for each. Both say in `sound` why nothing is heard: for a story, `what` is the word's `at`.
- `usePrivateLink(threadId)` stops the link of somebody without an account. Offer it only where `hasPrivateLink(part, members)`, and ask before with the words of `privateLink`. The question stays.
- What somebody told is in `mine` of each part of `useGathering`. Offer `deleteTurn(id)` there, and ask before with `deleteMine`. At `deleted` with `isAll`, nothing else is left on this page.
- `useGathering(threadId)` opens a question with its story, the sides and what was asked further, from any of its threads. `useListen` is the same for one thread alone. Both say by themselves what was heard: something typed once it is shown, and something spoken once it has played to its end. A question to the person looking stays new until they have answered it.
- `useThing({ kind, id })` opens a post, letter or memory. `useFile(mediaId)` shows a picture or film: give it a `key`, and call `broken()` on `onError`, because its address lasts only for minutes. `useSounds()` plays the voices, and one is enough for a whole page.

For a question that gathers the family:

- `parts` has each question or story, with `mayTell`, `mayConfirm`, `mayHandOver` and `mayLeave` for what the person looking may do. `isKnown(part.question)` is false while nobody but whoever asked can know of a question: before it opens, while it is checked or closed, or when it says `isKeptBack`. Don't say "Waiting for Appa" then, and `mayHandOver` is false too. For `isKeptBack` without a story say `ask.trouble.kept_back` there. A part without a `question` is a side, or a story whose question they may not hear.
- Put `waitsForMe` above everything else, or at the end if it came while the page was open. It leads to telling, `useTell(waitsForMe.threadId)`.
- Once somebody else was asked instead, the first isn't waited for any more, but their story is still welcome. So they have `mayTell` without `waitsForMe`.
- "Add your side", while `mayAddSide`, is `useSide(threadId)`, with the thread of the story it is added to. `send()` may come back with `soundsLikeItsOwn`: then offer `sendHere()` and `sendAsItsOwn()` as equals. `isReadyToAdd(state)` is for the button.
- The rest is `useAsk`, always with the `circleId`: `gatheringId` for one more question while `mayAskFurther`, `startedFrom` for a new story, and `insteadOf` for asking somebody else. With `instead` in its state there is nothing to say, only whom to choose.

For somebody's own page:

- `useProfile` has `save`, `allowAi` and `signOut`. While `hasUnsent`, an answer that wasn't sent waits on this phone: say above the button that signing out deletes it. A country is one of `countriesIn(language)`. Never choose one for them: leave it open until they have. A no to AI deletes at once what AI made of what they said. After a yes, ask once more before that, and say what goes and that their recordings stay. While something is `working`, their answer waits and is sent right after it, so pass on every tap, and switch those two buttons off only while `isLeaving`. Pass on a no always, also when the page shows one: after a lost answer their yes may have been kept. At `left`, go to where people sign in. `aiAnsweredAt` is when they last answered.
- Where a thread of `useGathering` has `changedAt`, the person looking is one of the two who talk, and can give it a title: `entitle(thread, typed)`. An empty one takes it away. `titled` says how it went. A new title is checked first, and until then others see the one from before. `thread.check` says so to whoever gave it, and nobody else has it.
- `useMyPicture(profile)` is for the picture beside their name, with the flow of `useProfile` of the same page: `choose(file)` and `takeAway()`. Switch these and `save` off while the other one is working. Only a small square from the middle leaves the phone, and at `not_readable` nothing did. After `kept`, look at `me.check` as well, with the words of `me.checkWithPicture` while `me.pictureId` is there: until the new one was looked at, others see the one from before. One that was taken away is gone at once, so never say then that others still see it. Nobody has to have one.
- `useFace(mediaId)` shows somebody's picture wherever their first letter stands. Draw the letter first and the picture over it, so nobody without one looks unfinished, and nothing moves. Take the id from a member's `pictureId`, or with `pictureIn(members, personId)` where there is only a name. Null means the letter, and never say why. A child has none, and neither does anybody on a page behind a private link.
- A letter has `circles`, as a post has: the circle where everybody has it, for whoever is in there. It is empty for a letter to one person, and for somebody who has left. So lead back to a circle only from there.
- A letter to one person is on its circle's timeline for the two alone. Its card says who it is from, and "Only for you" or, for its sender, "Only for Meera". Leave out its words, its files, whom it is about and its `check`: somebody may be looking on. Its own page shows all of it, and the page after sending has the `check` first, with whom to call.
- `useLettersOut` has the letters they sent that haven't arrived everywhere. On home, lead to them only while `sentOnTheWay` of `useHome` isn't 0: it counts exactly these, without a request of its own. Each opens as any letter does, and can be taken back there while `canTakeBack` says so.
- When `me.openedAgainAt` is there on the first page, an admin had closed their account and opened it again, perhaps because somebody else was in it. Show it with a way to `useWaysIn`: "Your account is open again. Please look at how one can sign in, and take away what isn't yours." It goes after 30 days, and one phone can't make it go on another. `home.ways-in` is its step.
- When `me.somethingWaits` is there on the first page, they are one of the two admins, and something waits that they may decide. Show one quiet line that leads to `/admin`: "Something waits for you to look at." Never say how much or what, because somebody may stand beside them. `home.something-waits` is its step.
- `useWaysIn` has the passkeys and the password. While `provesBy` is `password`, ask for the one they have before each change, and give it as `proof`. Otherwise the phone asks them by itself. At `recovery_code`, show nothing else until `writtenDown()`.

For Just me:

- `useJustMe` is the page that only they see, at `/just-me`: what is theirs and in no circle, and what they added. `comesFrom(entry, me)` says for each card where it is from, and `mayGo(kind, thing, me)` whether it goes when it is taken back or when they leave: say so before they add it, and only then. It looks like a circle and is none: nobody can be invited, and nothing is pinned. The door stands first on home, also for somebody without a circle. No page mixes all their circles, and `/me/timeline`, where one was, leads here.
- Its `find({ by, on })` shows only a year, a month or a day, and `on: null` shows everything again. By `happened` it has only what somebody has dated, in that order. While it is `looking`, or when that `failed`, never say that there is nothing on that day. `useCircle` has the same `find`, `search` and `looking` for the timeline of a circle.
- `whoHas(entry)` tells apart `only_me`, `not_yet`, which they shared and nobody else sees so far, and `shared`. Say it in words on each card. The names of the circles are in `entry.circles`, and there may be none: they left it. Don't say who sees it, since a letter or story may be for one person there.
- `useAdding({ kind, id }, isIn)` is the button on a post, a letter that has arrived, a memory and a story, with `inJustMe` of that thing. Say before they add it that it can go again without a word, and afterwards that nobody is told. Leave the button out for what is their own and in no circle where they are: that stands there by itself.
- `useNewMemory` keeps a title, words, pictures and `happened`, for themselves alone. `isReadyToKeep(state)` is for the button. At `kept`, go to `/memories/:memoryId`, where `useThing` shares it, once they were shown who would see it.
- `useChangingMemory(memoryId)` changes one of their own: title, words, `happened`, new pictures, and `takeOut(id)` for something in it. Say before they save who has it (`who`), and once `hasRemoved` that a file is deleted for good. `mayBeSaved(page)` is for the button. While `hasBeen(happened)` is false, that day is still to come: say so beside the year, here and wherever else they say when something happened. It isn't sent then, so don't let anybody fold that sentence away. After `look_again` it shows the memory as it is by now, with what they typed still there. Others read "Changed since" at `changed`.
- `usePuttingIn({ kind, id })` puts a story (`turn`, with the id of the turn), a post or a letter that has landed into one of their own memories with `into(memoryId)`, or into a new one with `call(title)` and `asNew()`. `isIn` says where it is then.

For a story in somebody's voice:

- `useMyVoice` lends one's own. Show every one of `VOICE_PROMISES` before `agree(true)`, and choose nothing for them, neither the yes nor a circle. It wants a recording made for this, of 3 to 14 seconds. `isReadyToLend(state)` is for the button. Once it is `lent`, other circles need no new recording, but a new yes. Before `takeBack()`, say what it deletes. While it `isVoiceBusy(state)`, nothing of it can change, so disable the circles and the yes. At `signed_out`, call `signedIn()` once they are in again: it goes on with what they pressed, lending or taking back, only when nothing was changed since.
- `useAloud(circleId)` has the `tales` on our shelf, the `voices` lent there, and the `readings`. `ask({ taleId, language, voiceOf })` has one read. With `inStandard`, say that it comes in the standard voice. `play`, `quiet` and `remove` are for each reading, and `remove` only while `mayDelete`.
- **On each reading, also while it plays, say that AI made it, whose voice it copies, and that it is no recording of them.** It never looks like a story that they told.
- At `toConfirm`, which has only those whom this reader invited and who have no card, ask "Is this really Paati?", and give the answer to `isThem`. Only after a yes can her voice be in `voices`. Don't say that she has lent it.

For sharing something, `usePosting({ circleId })`, where a circle is only what they came from. Nothing else is chosen for them, not even their only circle:

- `inMessage(state)` is all that would go, in an order that never changes: the voice with its `seconds`, the words, the photos, the films and the pages. Show it above the ways, whichever is open, with a "Take out" for each: `takeOut(flow, one)`. Ask before the voice or the words go, because they are nowhere else. When it grows, let the page go along, so that what is below stays under the finger as far as the page can scroll. A page that is loaded anew begins with nothing in it.
- `keepForMe()` is "Just me", among the circles, also for somebody who is in none. While `onlyMe`, nobody else gets it: leave out whom it is for, when it goes and what others learn of a child, say `memory.forYou`, and say "Keep it" on the button. A circle leaves it out, and it leaves out every circle. Coming from Just me, at `/post?only=me`, start with `usePosting({ onlyMe: true })` and open the field for words. Afterwards its `circleIds` are empty: say "Only you have this", and lead to Just me. From there it can be shared later, like any post of theirs.
- One screen can have it all: words, a recording, up to nine pictures or films with `add(files, 'picture')`, and paper with `add(files, 'page')`. They go together. Show what is in it, also what isn't on the part they look at. `FILE_TYPES` is for `accept`.
- `when` is `now`, a `day`, or `slow_post`. Now makes one post for all `chosen` circles. The other two make a letter for each circle, which its people see as an envelope until it lands. A letter needs somebody who can open it: `nobodyIn(state)` are the chosen circles where nobody else is yet. Say so beside the choice. It goes only to the others, and nowhere when there are none. `happened` counts only for a post, so ask for it only when `isPost(state)`.
- `sendTo('one')` and `chooseReader(personId)` send it to one person in one circle, always as a letter, also when it goes now. Coming from somebody, start with `usePosting({ circleId, personId })`. `readers` are all the others there. Those who are `not_joined` stand there too but can't be chosen, and `instead` says what works. The button names `reader`, never the circle, and so does the page afterwards: each thing then has `only`, which says how far it is.
- When `reader.may` is `ask`, it can go, and it waits. Ask there whether it is them, before and after, and give the answer to `isThem`. At `no` and `blocked` it can't be sent: say why. While `wasNoHere`, offer a small yes, because it may have been a slip.
- `read('voice')` and `read('page')` have AI write down the recording or type out the paper, only when they ask. At `may_we`, ask for their yes and call `allowAi()`. The words come into `words`: ask them to check, show what is `doubtful` and say that it was left out, and keep the paper beside it, whole, from when they ask.
- `isReadyToPost(state)` is for the button. Every trouble leaves everything as it was. While it is `sending`, nothing that goes can change, so disable what chooses it. What AI writes meanwhile comes into `words` afterwards, and then they press "Send" once more. At `signed_out`, call `signedIn()` once they are in again, never `send()`. At `check_needed`, say what is checked and call `agree()`. At `city_needed`, name those in `cityNeeded`. Those in `sentTo` have their letter already, and `send()` goes on with the others.
- At `shared`, look at each `check`, first at its `help`. While it is `checking`, `waiting`, `held` or `too_long`, nobody else sees the thing, so don't say that it is shared.
- What goes to a circle goes through `web/src/flows/sharing.ts` and nowhere else.

What became of it is `useThing`:

- Before their own post or memory goes to one more circle, show what `lookAtSharing(circleId)` says: who would see it, whether a child is in it, and until when they can stop it. Their yes is `share(circleId, mark)`. At `look_again`, look and ask once more. `useAskToShare(flow)` does all of it, and asks before taking it back too: `look(circleId)`, `askToTakeOut(circleId)`, `yes()` and `no()`.
- `share(circleId, null)` takes it out of one. Say before that it goes for everybody there. Afterwards `doing` is `stopped`, and `how` says what is true: `unseen`, that it never opened there; `taken_back`, no more than that; `gone`, that nobody there can see it any more. It is about that circle only: somebody may see it in another one.
- **At `gone`, they were looking at it, and it isn't there for them any more.** `useThing`, `useCircle`, `useGathering` and `useListen` have it. Show a calm sentence such as "This isn't here any more.", with a way home, never as something that went wrong, and never why. A voice has stopped by itself in the last two. Pictures, films and `useSounds` have to be drawn inside the page, so that they go with it.
- **Changing their own post:** `beginChange()`, then `draft` has the words, the day and the child, `write({ text })` puts in what they type, and `saveChange()` sends it, and `draft` is null again unless they typed on meanwhile. `forgetChange()` throws it away. Never keep it in the page: a page goes when they are signed out, and the draft is there again once they are back.
- `share`, `takeAway` and `translate`, with how it goes in `doing`. A post is one's own when its `circles` isn't null. At `left_circle`, offer `share(id, null)` for each circle in it that isn't in `circles` any more.
- `takeAway` deletes a post, takes back a letter while `canTakeBack(letter)`, and otherwise removes only their own copy. Ask before, and say which of the three it is.
- `translate` has AI put a letter in the reader's language. Leave the letter itself beside it.

`useHome` also has:

- `whatsNew`: `first`, the one thing to show large, `others`, at most three more, all by when they came, and `isMore`, when there is more in everything new, or may be. **Say "nothing new" only at `isNothing`.** Name who it is from and the circle, or that a letter is only for them, and never what is in it: somebody may be looking on. No numbers.
  `all` is for keeping the page still: **while home is open, nothing comes in or goes by itself**, or a finger lands on something else. Offer a button that takes no place in the page, and bring in what is new only at a tap. Offer it once what has come is here to be shown: a circle that `hasNew` isn't enough. What has gone leaves its place empty until home is opened again. `web-grey/src/as-opened.ts` does it.
- `useEverythingNew` has all of it at `/new`, the newest first, with `more` as on a timeline. A question stays there until it is heard, and everything else until it is opened. The page keeps its shape as home does. Older ones go below.
- `envelopes`: letters on their way to them, with who each is from and the day.
- `sentOnTheWay`: how many of their own haven't arrived everywhere. `useLettersOut` has them.
- `circles`, the oldest first, so that each can keep its place. `circlesInOrder(circles)` has the pinned ones first, and then the one where something arrived last.
- `pin(circleId, pinned)`, which puts one after those that are pinned, or takes it away. How it goes is in `pinning`. At `three_pinned`, say that one has to go first.

At the trouble `too_many_circles`, starting one or joining, say that they are in as many circles as one person can be, and that leaving one makes room.

For the way in:

- A password always works. Offer a passkey only while `canPasskey` is true. `no_passkey` means that the phone made none, or that they said no when it asked.
- At `recovery_code`, show the code, and call `writtenDown()` once they have it. It never comes again.
- `useJoin` takes what `useSecret` gives, as `useAnswer` does. With `me`, they only `accept()`. Somebody with an account signs in on top of the page, and then `open()` shows it anew.
- In `useAsk`, `add()` puts somebody without an account into a circle in `addTo`, and chooses them. `people` can be empty while `addTo` isn't.
- `useTell` is for somebody who was asked and has an account. Open it for a thread whose `teller` is the person looking, while there is no story. They talk or type, as in `useSide`, and a recording goes first: when both are there, say which one is sent, and offer to delete the recording (`recordAgain()`) and send the words. Say nothing of that while they still talk. Ask about AI only when `mayAskAi`, and only for a recording. While nobody has asked them, typed words are never translated, so say that. What they recorded or typed survives a reload, and `isTyped` says afterwards which one went. At `already_sent`, lead to the story. When it isn't there any more, because they deleted it, the trouble is `failed`, and what they typed goes when they press once more. While the question is being put into their language, it looks for that by itself. Once `late` isn't null, offer `showTheirWords` below everything else, so that nothing moves. `showsAndReads` then brings the question into sight.

### The steps

A step is `data-step="..."` on the element itself. The names are the same in every design, so one test and one film can play them all. Home is at `/`, and what comes back from `ask` is at `/answer#token`.

Every page has a way on, so that nobody is stuck and a test can tap its way anywhere: `go.home`, `go.circles` and `go.back`. No design may leave these out. A page needs only the ones that fit it, but from every page they lead home, except where a child holds the phone.

| Step                                                                    | On what                                                                                                              |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `sign-in.email`, `sign-in.password`                                     | The two fields                                                                                                       |
| `sign-in.go`                                                            | The button. `/` shows the form to whoever is signed out                                                              |
| `home.ask`                                                              | What opens asking, on the home screen                                                                                |
| `home.share`                                                            | What opens sharing at `/post`, with nothing chosen. Also for somebody without a circle                               |
| `ask.who`                                                               | One person to choose, on each of them. Left out when somebody is chosen already                                      |
| `ask.question`                                                          | The field for typing a question. It may appear only after choosing to write                                          |
| `ask.record`, `ask.stop`                                                | Starting and stopping a recording. It can be the same button, with the other name                                    |
| `ask.play-back`                                                         | Hearing one's own recording                                                                                          |
| `ask.write`                                                             | Optional. Going from saying a question to writing it, where `ask.question` isn't there yet                           |
| `ask.send`                                                              | Sending it                                                                                                           |
| `ask.link`                                                              | The address to pass on. It has the whole address as its value, its `href` or its text                                |
| `answer.open`                                                           | What Appa sees first, and taps: the question then plays                                                              |
| `answer.what-is-checked`                                                | The words about the check, in sight before he can record                                                             |
| `answer.hear-page`                                                      | Optional. "Hear this page", only where `pageToHear` gives something                                                  |
| `answer.question`                                                       | The question, seen while it plays                                                                                    |
| `theirs.show`                                                           | Optional. The question came in their language while it was open, and a tap shows it                                  |
| `theirs.by-ai`, `theirs.original`                                       | There and at `/threads/:threadId`: that AI translated it, and what was typed                                         |
| `answer.record`, `answer.stop`, `answer.play-back`                      | As for asking                                                                                                        |
| `answer.words-instead`                                                  | Only when both are there. Deletes the recording, so that what they typed can go                                      |
| `answer.say`, `answer.write`, `answer.words`, `answer.which-goes`       | Only with an account: the two ways, the field, and which one is sent when both are there                             |
| `answer.ai-yes`, `answer.ai-no`                                         | "May Anvaya write this down and translate it?" Neither is chosen for him, and he can't send before                   |
| `answer.send`                                                           | Sending his story                                                                                                    |
| `answer.still-here`, `answer.mine`                                      | The question isn't open to them any more, by link or at `show: 'closed'`: what they recorded is still there, to hear |
| `answer.thanks`                                                         | Seen once it has arrived. Never while it is still only on his phone                                                  |
| `home.new-answer`                                                       | A story that whoever asked hasn't heard yet. It opens listening                                                      |
| `home.new-question`                                                     | A question that somebody asked the person looking. It opens telling, or the question with `listen.tell`              |
| `home.new-letter`, `home.new-post`, `home.new-memory`                   | Something shared that they haven't opened. It opens it                                                               |
| `home.new-reply`                                                        | Somebody replied to something that they have opened, or that is their own. It opens there                            |
| `home.show-new`                                                         | Optional. While home is open, something new has come, and a tap brings it in                                         |
| `home.more`                                                             | To everything new, at `/new`, when home doesn't show all of it. The names there are the same as on home              |
| `new.none`                                                              | There, that nothing is new                                                                                           |
| `listen.title`                                                          | The title of a story, when it has one                                                                                |
| `title.open`, `title.words`, `title.save`, `title.saved`, `title.check` | For the two who talk: giving a title, changing it or taking it away, that it is saved, and how far its check is      |
| `listen.tell`                                                           | Optional. What opens telling. There, the names from `answer.question` to `answer.thanks` are the same                |
| `listen.play`                                                           | Playing the original story                                                                                           |
| `listen.words`                                                          | The captions, or why there are none                                                                                  |
| `listen.open-words`                                                     | Opens the captions, where they came while the page was open. Playing the story does too                              |
| `story.read`                                                            | Having it read by AI, there from the start. The rest opens below it                                                  |
| `story.read-standard`, `story.read-own`                                 | Which voice, where there is a choice. Then `aloud.play`                                                              |
| `story.trouble`                                                         | Why that didn't work                                                                                                 |
| `story.say-yes`                                                         | Below that, only for the teller, who hasn't said yes to AI: to their own page, where they can                        |
| `listen.yes-its-them`                                                   | "Yes, that's them", which lets the circle hear it. Only for whoever asked, and only once                             |
| `check.help`                                                            | Where to find help, wherever a `check` with `help: true` is shown, also when its status is `fine`                    |
| `help.call`                                                             | Each button in that card that calls, at once in sight                                                                |
| `help.more`                                                             | What opens the rest of that card                                                                                     |
| `help.need`                                                             | "Need help?", which is always there and opens every number                                                           |
| `listen.ask-next`                                                       | Asking the same person something more                                                                                |

The next flow, "A family begins", opens an account, starts a circle, and invites somebody who joins. An optional one may be missing.

| Step                                                                              | On what                                                                                               |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `sign-in.with-password`, `sign-up.with-password`, `join.with-password`            | Optional. Choosing the password, where a passkey is offered first                                     |
| `sign-in.forgotten`                                                               | Opens the form for a forgotten password. It is there only while `useForgotten` offers it              |
| `forgotten.email`, `forgotten.send`, `forgotten.sent`, `forgotten.again`          | The field, the button, that an email comes if there is an account, and trying another email           |
| `new-password.words`, `new-password.save`                                         | At `/reset-password`                                                                                  |
| `new-password.done`, `new-password.unusable`                                      | Leads to signing in, once it is chosen, or when the link is no good                                   |
| `sign-up.open`                                                                    | Optional. What opens the form for a new account, on `/`                                               |
| `sign-up.name`, `sign-up.email`, `sign-up.password`                               | The fields                                                                                            |
| `sign-up.go`                                                                      | The button. Afterwards `/` shows home                                                                 |
| `circle.name`, `circle.start`                                                     | The field and the button, on a home without a circle                                                  |
| `circle.open`                                                                     | Optional. What opens the circle's page, when inviting is there and not on home                        |
| `invite.open`                                                                     | Optional. What opens inviting                                                                         |
| `invite.name`, `invite.go`                                                        | The field and the button. No email is given, so a link comes back                                     |
| `invite.their-place`, `invite.email`, `invite.emailed`                            | Optional. Somebody who is there without an account, the field for an email, and that it is on its way |
| `invite.address`, `invite.take-back`, `invite.yes-take-back`, `invite.taken-back` | Optional. Where that email goes, and taking that very invitation back after one question              |
| `invite.not-taken-back`, `invite.look-after`                                      | Optional. Why it isn't taken back, and the way to who is in the circle, at `not_found`                |
| `invite.link`                                                                     | The address to pass on, as for `ask.link`                                                             |
| `invite.another`                                                                  | Optional. After that, back to the form for the next one                                               |
| `ask.add`, `ask.add-name`, `ask.add-go`                                           | Optional. Opening the form for somebody who isn't in the circle, its field, and its button            |
| `sign-up.with-passkey`, `join.with-passkey`, `sign-in.with-passkey`               | Optional. Seen only where the phone can keep a passkey                                                |
| `recovery.code`, `recovery.written-down`                                          | After a new passkey: the code, and "I have written it down"                                           |
| `join.email`                                                                      | Optional. Only when the invitation needs one                                                          |
| `join.password`, `join.go`                                                        | The field and the button. Afterwards `home.ask` is there for whoever joined                           |
| `join.decline`, `join.home`                                                       | Saying no to an invitation, and the way to `/` from there or from an invitation that no longer works  |

The page of a circle, at `/circles/:circleId`, and what is on it, at `/posts/:postId`, `/letters/:letterId`, `/memories/:memoryId` and `/threads/:threadId`:

| Step             | On what                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| `circle.card`    | What opens one thing on the timeline, on each of them                                                         |
| `circle.older`   | What shows what came before. Only while there is something                                                    |
| `circle.picture` | Optional. The first picture of a post, on its card                                                            |
| `thing.words`    | The words of a post or letter, on its own page. Left out when there are none                                  |
| `thing.play`     | Playing a voice in it, on each                                                                                |
| `thing.file`     | A picture or film in it that can be seen, on each                                                             |
| `thing.show-it`  | Optional. Somebody else changed it while it was open. The old one is gone at once, and this shows the new one |

A question that gathers the family, at `/threads/:threadId`, for each of its threads. The `listen.*` steps are on it too, `listen.play` first on the story itself, and `listen.ask-next` is asking one more thing, or a new story for whoever didn't ask:

| Step                                                                                                                                         | On what                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `gathering.waits`                                                                                                                            | "Paati is waiting for you", first, or last if it came late. With `listen.tell`  |
| `gathering.waiting-for`                                                                                                                      | Whom whoever asked waits for, on each                                           |
| `gathering.somebody-else`                                                                                                                    | Asking somebody else the same, beside it. Then come `ask.who` and `ask.send`    |
| `gathering.kept-back`                                                                                                                        | A question that was kept back because of its child: nobody else can be asked it |
| `gathering.add-side`                                                                                                                         | "Add your side"                                                                 |
| `side.words`, `side.record`, `side.stop`, `side.play-back`                                                                                   | As for asking                                                                   |
| `side.write`                                                                                                                                 | Optional. Going from saying it to writing it                                    |
| `side.ai-yes`, `side.ai-no`                                                                                                                  | Only for a recording, and only when they weren't asked before                   |
| `side.send`                                                                                                                                  | Adding it                                                                       |
| `side.here`, `side.its-own`                                                                                                                  | After the hint: both ways, as equals                                            |
| `side.done`                                                                                                                                  | Seen once it has arrived                                                        |
| `gathering.side`                                                                                                                             | Each side                                                                       |
| `gathering.leave`                                                                                                                            | Making a side a story of its own                                                |
| `mine.delete`, `mine.yes-delete`, `mine.deleted`                                                                                             | Deleting one's own story, side or reply, its yes, and that it is deleted        |
| `say-to.open`, `say-to.record`, `say-to.stop`, `say-to.write`, `say-to.words`, `say-to.ai-yes`, `say-to.ai-no`, `say-to.send`, `say-to.sent` | Saying something about a story only to one person                               |
| `say-to.back`                                                                                                                                | Back to the story, once it was sent                                             |
| `words.word`, `words.suggested`, `words.card`, `words.hear`, `words.close`                                                                   | A word of a story, one that AI suggests, and the card that a tap opens          |
| `words.spelled`                                                                                                                              | Optional. How a suggested word sounds, in other letters, on its card            |
| `words.no-card`                                                                                                                              | Why a tapped word can’t open                                                    |
| `words.keep`, `words.kept`, `words.let-go`                                                                                                   | Keeping it, and letting it go                                                   |
| `words.open`, `words.one`                                                                                                                    | "Our words" of a circle                                                         |
| `link.stop`, `link.yes-stop`, `link.stopped`                                                                                                 | Stopping the private link of a question                                         |
| `puppets.stage`, `puppets.open`                                                                                                              | The puppets of a story, and the line that opens them. Playing it opens them too |
| `puppets.take-out`, `puppets.put-back`, `puppets.yes`, `puppets.no`, `puppets.shown`                                                         | Choosing them                                                                   |
| `show.scene`                                                                                                                                 | Each scene that is drawn, wherever a story has puppets, also in a child’s hand  |
| `puppets.first`                                                                                                                              | On the page for a shelf: there is a show that nobody has looked at yet          |
| `puppets.end`, `puppets.yes-end`                                                                                                             | Ending them for good, for whoever told the story                                |
| `puppets.trouble`                                                                                                                            | Why that hasn't worked, for both of them                                        |
| `come-back.open`, `come-back.code`, `come-back.go`, `come-back.trouble`, `come-back.not-here`                                                | Coming back with a recovery code                                                |
| `circle.delete`, `delete.name`, `delete.password`, `delete.yes`, `delete.trouble`, `delete.done`                                             | Deleting a circle, from the care page, and what shows once it is gone           |
| `deleted.open`, `deleted.circle`, `deleted.none`, `deleted.bring-back`, `deleted.yes`, `deleted.trouble`, `deleted.back`                     | The deleted circles, from one's own page, and bringing one back                 |
| `account.close`, `account.password`, `account.yes-close`, `account.trouble`, `account.nobody-else`, `account.closed`                         | Closing one's own account                                                       |
| `care.open`                                                                                                                                  | "Look after this circle", on a circle's page                                    |
| `circle.my-children`                                                                                                                         | On the page of a circle: to their own children, and how each is there           |
| `care.person`                                                                                                                                | Each person there, for whoever runs it                                          |
| `care.let-run`, `care.yes-let-run`, `care.stop-running`, `care.yes-stop-running`                                                             | Who runs it                                                                     |
| `care.take-out`, `care.yes-take-out`, `care.done`                                                                                            | Taking somebody out, and that it is done                                        |
| `care.invited`, `care.take-back`, `care.taken-back`                                                                                          | The open invitations of a circle                                                |
| `care.name`, `care.save-name`, `care.renamed`                                                                                                | Its name                                                                        |
| `care.without-children`, `care.yes-without-children`, `care.is-without-children`, `care.children-out`                                        | Keeping children out of it                                                      |
| `care.leave`, `care.yes-leave`, `care.left`, `care.only-one`                                                                                 | Leaving, and why the only one who runs it can't                                 |
| `gathering.new-story`                                                                                                                        | "Start a new story"                                                             |
| `gathering.link`                                                                                                                             | What it started from, and what it led to, on each                               |

Somebody's own page, at `/me`, and how they sign in, at `/me/ways-in`:

| Step                                                      | On what                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `me.open`                                                 | From home to it                                                                 |
| `me.name`, `me.language`, `me.city`, `me.country`         | The fields                                                                      |
| `me.save`, `me.saved`                                     | Saving, and seen once it is                                                     |
| `picture`, `picture.choose`                               | The part for one's own picture, and choosing one from the phone                 |
| `picture.kept`, `picture.take-away`, `picture.taken-away` | Seen once it is saved, taking it away, and seen once it is gone                 |
| `face.picture`                                            | Seen wherever somebody's picture stands in place of their first letter          |
| `me.ai-yes`, `me.ai-no`                                   | Their answer about AI                                                           |
| `me.ai-yes-no`, `me.ai-keep`                              | Only after a yes: sure about the no, or leaving it                              |
| `me.ai-since`                                             | When they last answered                                                         |
| `me.ways-in`                                              | To how they sign in                                                             |
| `me.sign-out`                                             | Signing out on this phone                                                       |
| `me.unsent`                                               | Above it, only while an answer that wasn't sent waits: signing out deletes it   |
| `ways-in.add-passkey`, `ways-in.new-password`             | Beginning either                                                                |
| `ways-in.proof`                                           | The password they have now                                                      |
| `ways-in.email`, `ways-in.password`                       | Only the first password needs an email                                          |
| `ways-in.save`                                            | Doing it                                                                        |
| `ways-in.passkey`                                         | Each passkey                                                                    |
| `letters.open`, `letters.letter`                          | At `/letters`: from home to the letters that are on their way, and each of them |
| `ways-in.done`                                            | Seen once it was done                                                           |

Just me, at `/just-me`, and a new memory, at `/me/memory`:

| Step                                                           | On what                                                                                                                 |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `circle.card`, `circle.older`                                  | As on the page of a circle                                                                                              |
| `just-me.open`                                                 | On home, always first, in the list of circles and on their own page: to Just me                                         |
| `just-me.add`, `just-me.take-out`                              | The button on one thing, and the same once it is there                                                                  |
| `just-me.may-go`, `just-me.is-in`, `just-me.is-out`            | What stands beside it: before, once it is there, and after they took it out                                             |
| `just-me.from`                                                 | On each card there: where it is from                                                                                    |
| `timeline.find`                                                | What opens finding a day                                                                                                |
| `timeline.by-happened`, `timeline.by-arrived`                  | When it happened, or when it reached them                                                                               |
| `timeline.year`, `timeline.month`, `timeline.day`              | The fields. The last two may stay open, and appear only after the one before                                            |
| `timeline.go`, `timeline.all`                                  | Finding it, and going back to everything                                                                                |
| `timeline.found`                                               | Which days they are looking at, once those are there                                                                    |
| `memory.open`                                                  | From the timeline to a new memory                                                                                       |
| `post.open-only-me`                                            | From the timeline: something only for themselves, with "Just me" chosen                                                 |
| `memory.title`, `memory.words`                                 | The fields                                                                                                              |
| `memory.year`, `memory.month`, `memory.day`                    | When it was. As for finding a day                                                                                       |
| `memory.keep`                                                  | Keeping it. Afterwards comes the page of that memory                                                                    |
| `memory.who`, `memory.thing`, `memory.take-out`, `memory.save` | At `/memories/:memoryId/change`: who has it now, each thing in it, removing one, and saving. `thing.change` leads there |
| `memory.put`, `memory.into`, `memory.see`                      | "Put it into a memory" on a story, a post or a letter, one of their own memories there, and opening it afterwards       |

Lending one's voice, at `/me/voice`, and stories read aloud, at `/circles/:circleId/aloud`:

| Step                                                   | On what                                                      |
| ------------------------------------------------------ | ------------------------------------------------------------ |
| `voice.open`                                           | From their own page to it                                    |
| `voice.record`, `voice.stop`, `voice.play-back`        | As for asking                                                |
| `voice.circle`                                         | Each circle. None is chosen for them                         |
| `voice.promise`                                        | Each of the promises, all of them in sight before the yes    |
| `voice.agree`                                          | Their yes to all of it. It isn't given for them              |
| `voice.lend`                                           | The button                                                   |
| `voice.lent`                                           | Seen while it is lent, with where                            |
| `voice.take-back`, `voice.yes-take-back`, `voice.keep` | Taking it back, once they were told what goes, or leaving it |
| `voice.taken-back`                                     | Seen afterwards                                              |
| `aloud.open`                                           | From the page of a circle to it                              |
| `aloud.is-them`, `aloud.not-them`                      | Whether somebody is really them. Only while that is asked    |
| `aloud.lent`                                           | Each person who lent their voice here                        |
| `aloud.tale`                                           | Each tale on the shelf                                       |
| `aloud.voice`, `aloud.standard`                        | Each voice to choose, and the standard one                   |
| `aloud.ask`                                            | Having it read                                               |
| `aloud.reading`                                        | Each reading                                                 |
| `aloud.made-voice`                                     | On each, that AI made it and whose voice it copies           |
| `aloud.play`, `aloud.delete`                           | On each, once it is read, and for whoever may delete it      |

Replying to a post, a letter or a memory:

| Step                                                                                                                                                                                                       | On what                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `replies.of`                                                                                                                                                                                               | What is said under a post, a letter or a memory in one circle                                                         |
| `replies.reply`                                                                                                                                                                                            | “Reply”, right below it. It leads to `/posts/:id/reply?in=...`, and the same below `/letters/:id` and `/memories/:id` |
| `replies.one`, `replies.gone`                                                                                                                                                                              | One reply, and the place of one that has gone                                                                         |
| `replies.show-new`, `replies.earlier`                                                                                                                                                                      | “Somebody has replied. Show it”, and those from before                                                                |
| `replies.more`, `replies.delete`, `replies.yes-delete`                                                                                                                                                     | What can be done with one reply, deleting one's own, and its yes                                                      |
| `reply.who`                                                                                                                                                                                                | Where it goes                                                                                                         |
| `reply.way-say`, `reply.way-write`, `reply.way-picture`, `reply.way-page`, `reply.choose-picture`, `reply.choose-page`, `reply.file`, `reply.message`, `reply.in-it`, `reply.take-out`, `reply.goes-along` | As for sharing                                                                                                        |
| `reply.record`, `reply.stop`, `reply.play-back`, `reply.words`                                                                                                                                             | As for asking                                                                                                         |
| `reply.send`, `reply.agree`, `reply.see`                                                                                                                                                                   | Sending it, agreeing to the check first, and going to one that was sent already                                       |

Sharing something, at `/post?circle=...`, and what its writer can do with it afterwards, where it is opened:

| Step                                                                  | On what                                                                                                       |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `post.open`                                                           | "Share something", on the page of a circle                                                                    |
| `post.way-say`, `post.way-write`, `post.way-picture`, `post.way-page` | The ways. Optional when all of them are in sight                                                              |
| `post.message`, `post.in-it`, `post.take-out`                         | The list of all that is in it, each line, and the button that takes it out                                    |
| `post.how`                                                            | The line above the ways: "How?", then "Add more"                                                              |
| `post.again`, `post.replaces`                                         | Recording again, and the question before it                                                                   |
| `post.yes-again`, `post.keep-voice`                                   | Yes and no to that                                                                                            |
| `post.takes-out`, `post.yes-out`, `post.keep-it`                      | The question before the voice or the words go, yes and no                                                     |
| `post.goes-along`                                                     | Right above "Send", once more than one kind is in it: all that goes                                           |
| `post.record`, `post.stop`, `post.play-back`                          | As for asking                                                                                                 |
| `post.words`                                                          | The field                                                                                                     |
| `post.choose-picture`, `post.choose-page`                             | The fields for files, which may be out of sight. The first one takes films too                                |
| `post.file`                                                           | Each file that was chosen                                                                                     |
| `post.page`                                                           | Optional. Each page of paper, whole, right above the words that AI typed out                                  |
| `post.read`, `post.allow-ai`                                          | Having AI write it down or type it out (a page only with `typesOutPages`), and saying yes to AI               |
| `post.circle`                                                         | Each circle                                                                                                   |
| `post.only-me`, `post.for-me`                                         | "Just me" beside the circles, and what that means                                                             |
| `post.open-to-one`                                                    | On the card of a person in a circle: to this page, with that person chosen                                    |
| `post.to-everybody`, `post.to-one`                                    | Whom it is for, once a circle with somebody else in it is chosen                                              |
| `post.reader`, `post.instead`                                         | Each person there. For somebody who hasn't joined, what works instead                                         |
| `post.only`, `post.not-to-them`                                       | That nobody else learns of it (not beside `post.allow-child`), or why it can't go to them                     |
| `post.is-them`, `post.not-them`                                       | Whether it is really them, before it goes and afterwards while it waits                                       |
| `post.when-now`, `post.when-slow`, `post.when-day`, `post.day`        | When, and the field for the day                                                                               |
| `post.hour`                                                           | Optional. The hour of that day, where whoever sends it is                                                     |
| `post.nobody-yet`                                                     | Optional. Under "When", that nobody else is in a chosen circle yet                                            |
| `post.happened`, `post.year`                                          | Optional. Opening the date when it happened, and its year                                                     |
| `post.send`, `post.agree`                                             | Sharing it, and agreeing to the check first                                                                   |
| `post.back`                                                           | On from there, once it was shared: to the circle, or to Just me when only they have it                        |
| `post.my-city`                                                        | Only when their own city is missing: to saying where they live, without losing what they wrote                |
| `post.done`                                                           | Each thing that was made, afterwards. A tap opens it                                                          |
| `thing.change`, `thing.new-words`, `thing.save`                       | Changing a post: the button, the field, and keeping it                                                        |
| `thing.circle`                                                        | Each circle, for sharing it there or taking it back                                                           |
| `thing.take-away`, `thing.yes-take-away`, `thing.gone`                | Deleting, taking back or removing it, the question whether they are sure, and what comes after                |
| `thing.delivery`                                                      | Whom a letter goes to, and how it is getting on, on each                                                      |
| `thing.translate`                                                     | Having a letter translated                                                                                    |
| `calm.opens`                                                          | When something opens, for whoever shared it. Nobody else ever sees this                                       |
| `calm.stop`, `calm.stopped`                                           | Stopping it before that, and what is said afterwards                                                          |
| `calm.warning`, `calm.share`, `calm.not`                              | Who would see it, before it goes to one more circle, with the yes and the no                                  |
| `calm.take-out`                                                       | The yes to taking it out of a circle where it is open, once they were asked                                   |
| `calm.gone`                                                           | Instead of a page whose thing was taken away while somebody looked at it                                      |
| `circles.circle`                                                      | That circle, in the list of circles                                                                           |
| `circles.start-another`                                               | Below that list. It opens the form with `circle.name` and `circle.start`, and then the page of the new circle |
| `circle.see-circles`                                                  | Beside "it was started already": back to the list, or to it from home                                         |
| `circle.not-now`                                                      | Closes the form for another circle again                                                                      |
| `circle.pin`                                                          | Pins that circle, or takes the pin away. In the list of circles, on each                                      |
| `home.envelope`                                                       | Each letter on its way to them                                                                                |

Children, at `/children`, and one of them at `/children/:childId`:

The page of one child has everything about them, in this order: nickname and age, a phone that they have now, giving them the phone, each circle and whose yes is missing, sharing and asking something for them, the shelf, what was shared, the other parent, and last removing them. `usePartsOfChild` says which of these there are, and when nothing of the child may stay. Two columns may stand side by side where there is room.

| Step                                                                                                 | On what                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `children.open`                                                                                      | From one's own page to them                                                                                                                |
| `children.child`                                                                                     | Each child, to their page                                                                                                                  |
| `children.new`                                                                                       | Opening the fields for a new one. Optional when they are in sight                                                                          |
| `child.name`, `child.age`                                                                            | The nickname and the age group, also when they are changed                                                                                 |
| `child.guardian`                                                                                     | Saying that they are the parent or guardian                                                                                                |
| `child.circle`                                                                                       | Each circle where a new child will be allowed at once                                                                                      |
| `child.make`                                                                                         | Making the profile                                                                                                                         |
| `child.change`, `child.save`, `child.saved`                                                          | Changing it, keeping that, and seen once it is kept                                                                                        |
| `child.share`, `child.ask`                                                                           | From a child's page to sharing or asking something for them                                                                                |
| `child.again`                                                                                        | On a child's page: trying again, where a part of it didn't come. The other parts stay                                                      |
| `child.shelf`, `child.shared`                                                                        | On a child's page: opening the shelf, and what they shared for the child. The shelf opens by itself when a story has to be looked at again |
| `child.post`                                                                                         | Each thing that they shared for the child, on the child's page                                                                             |
| `post.child`, `ask.child`                                                                            | Each child, when something is shared or asked. Only for whoever looks after one                                                            |
| `shelf.choose`, `shelf.child`                                                                        | On a story, for whoever looks after a child: choose it for them. The second only with several children                                     |
| `shelf.title`, `shelf.look`, `shelf.play`, `shelf.put`, `shelf.back`                                 | A parent gives it a title, looks at what the child would get, hears all of it, and puts it on the shelf                                    |
| `shelf.again`, `shelf.off`                                                                           | On the child's page: look at a changed story again, or take one off                                                                        |
| `child.hand-over`, `view.limit`, `view.open`                                                         | A parent gives the phone to the child: what it means first, each choice of how long, then doing it                                         |
| `view.night`                                                                                         | Seen when the time is over                                                                                                                 |
| `child.phones`, `child.end-view`, `child.view-ended`                                                 | On the child's page, on another phone: that the child has one now, ending it, and seen once it has ended                                   |
| `view.story`, `view.play`, `view.back`                                                               | The child's own: a story on the shelf, hearing it, back to the shelf                                                                       |
| `view.leave`, `view.password`, `view.yes-leave`, `view.passkey`, `view.stay`                         | The adult takes the phone back with their password or passkey, or it was the child who tapped                                              |
| `child.place`, `child.allow`, `child.keep-out`, `child.yes-keep-out`                                 | On the child's page: each circle and how it is there, saying yes to it, taking the child out, and the yes to that                          |
| `child.take-back-yes`                                                                                | There, while another parent still has to answer: taking the yes back                                                                       |
| `whose.both`                                                                                         | "Another parent or guardian and I", when asked who looks after the child, after the yes to a circle                                        |
| `whose.who`, `whose.yes-ask`, `whose.asked`                                                          | Asking a person there to say whose child it is: each one to choose, the yes, and seen once they were asked                                 |
| `whose.yes`, `whose.thanks`                                                                          | For whoever was asked: the yes, and what comes after                                                                                       |
| `parent.ask`, `parent.yes-ask`, `parent.take-back`, `parent.step-back`, `parent.yes-step-back`       | Asking somebody to be the other parent, once they know what that means. Taking that back. Stepping back oneself                            |
| `parent.request`, `parent.circle`, `parent.guardian`, `parent.yes`, `parent.no`                      | For whoever is asked, at home and at `/children`: the question, each circle, that they are the parent or guardian, and their answer        |
| `post.allow-child`, `ask.allow-child`                                                                | Their own yes to a circle where the child isn't allowed yet                                                                                |
| `circle.child`                                                                                       | Each child on a circle's page. For their parents it leads to the child's page, and for nobody else                                         |
| `tag.open`, `tag.agree`, `tag.words`, `tag.whose`, `tag.what`, `tag.save`, `tag.remove`, `tag.saved` | Who they are in this circle: yes to a suggestion, their own words, or whose and what                                                       |
| `child.remove`, `child.yes-remove`, `child.removed`                                                  | Removing it, the yes once they know what goes, and what comes after                                                                        |

Saying that something is wrong, on anything that somebody else shared. What they reported is at `/me/reports`, and whom they blocked at `/me/blocked`:

| Step                                                                                                    | On what                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `report.open`                                                                                           | "Something is wrong here", or `openQuestion` and `openStory` where both are                                                                                                                                                                                                        |
| `circle.person`                                                                                         | Somebody else on the page of a circle. A tap shows what can be done about them                                                                                                                                                                                                     |
| `circle.call`, `circle.call-name`, `circle.call-save`, `circle.call-saved`                              | There: what they call this person, the field, saving it, and seen once it is saved                                                                                                                                                                                                 |
| `circle.about`, `circle.their-name`, `circle.their-language`, `circle.about-save`, `circle.about-saved` | There, for a core member about somebody who has not joined: the name and the language                                                                                                                                                                                              |
| `report.person`, `report.circle`, `report.thread`                                                       | "Something is wrong with this name", of somebody, of a circle and of a story's title                                                                                                                                                                                               |
| `report.kind`                                                                                           | Each kind of harm to choose                                                                                                                                                                                                                                                        |
| `report.only-an-admin`                                                                                  | Seen for `child_sexual` before they send it: only an admin can open it again                                                                                                                                                                                                       |
| `report.told-at-once`                                                                                   | Seen for each kind of `TOLD_AT_ONCE` before they send it: an admin can look, and nobody watches day and night                                                                                                                                                                      |
| `report.in-danger`                                                                                      | For violence and a threat: whom to call, before they send it and afterwards                                                                                                                                                                                                        |
| `report.send`, `report.done`                                                                            | Sending it, and seen once it arrived                                                                                                                                                                                                                                               |
| `report.take-back`, `report.taken-back`                                                                 | Right afterwards or in the list, and seen once it was done                                                                                                                                                                                                                         |
| `reports.open`, `reports.report`                                                                        | From their own page to the list, and each of them                                                                                                                                                                                                                                  |
| `taking.child`, `taking.runs`                                                                           | "Not right for my child", and "Take it out of this circle", on somebody else's post or memory. `taking.child` is also on somebody else's question, story and side that photos, films or pages came with. `taking.runs` is on somebody else's story and side too, where it hides it |
| `taking.sure`, `taking.circle`, `taking.yes`, `taking.no`                                               | What it does, each circle to choose when there are several, and the two answers                                                                                                                                                                                                    |
| `taking.done`                                                                                           | On from there, once it is out                                                                                                                                                                                                                                                      |
| `story.hidden`                                                                                          | On a story or side hidden in this circle, only for whoever told it: that they did nothing wrong, that it stays theirs, and the names of whom to contact                                                                                                                            |
| `story.contact`                                                                                         | In it, one for each person who can show it again: writing to them                                                                                                                                                                                                                  |
| `story.back`                                                                                            | Seen in its place, once it is back while they look at it, if it was hidden already when the page opened. Otherwise `story.hidden` only goes                                                                                                                                        |
| `hidden.story`                                                                                          | On "Look after this circle", each story hidden there: whose it is and of which day, never what is in it                                                                                                                                                                            |
| `hidden.show`, `hidden.back`                                                                            | In it: showing it again, and seen once it is back                                                                                                                                                                                                                                  |
| `taken.open`, `taken.thing`, `taken.asked`, `taken.allow`                                               | From their own page to what they took out, each of them, that its author asks, and letting it back                                                                                                                                                                                 |
| `taken.trouble`                                                                                         | Why letting it back did not work                                                                                                                                                                                                                                                   |
| `out.line`, `out.may-return`                                                                            | For its author, one for each circle, and that they can share it there again                                                                                                                                                                                                        |
| `out.ask`, `out.asked`                                                                                  | Asking whoever took it out, and seen once they have                                                                                                                                                                                                                                |
| `out.ask-admins`, `out.yes-ask-admins`, `out.admins`                                                    | Asking an admin, the yes to them seeing it, and how that stands                                                                                                                                                                                                                    |
| `blocking.open`                                                                                         | From their own page to whom they blocked                                                                                                                                                                                                                                           |
| `blocking.who`                                                                                          | Each person who can be blocked                                                                                                                                                                                                                                                     |
| `blocking.means`, `blocking.yes`, `blocking.keep`                                                       | After what it does was said: blocking them, or not                                                                                                                                                                                                                                 |
| `blocking.blocked`, `blocking.unblock`                                                                  | Each person they blocked, and the button in it                                                                                                                                                                                                                                     |
| `blocking.done`                                                                                         | Seen once either was done                                                                                                                                                                                                                                                          |
| `dispute.open`                                                                                          | "Ask somebody to look", on what is held                                                                                                                                                                                                                                            |
| `dispute.yes`, `dispute.no`                                                                             | After what an admin sees was said                                                                                                                                                                                                                                                  |
| `dispute.waits`, `dispute.answered`                                                                     | Seen while they wait, and once an admin looked and it stays closed                                                                                                                                                                                                                 |
| `dispute.changing`                                                                                      | "If you change it, we look again", under whatever is held and can be changed                                                                                                                                                                                                       |

The pages of the two admins, at `/admin`. Nothing in the app leads there:

| Step                                | On what                                                                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin.password`, `admin.enter`     | Proving once more who they are. Without a password, the button asks the phone                                                                           |
| `admin.case`                        | Each one that waits                                                                                                                                     |
| `admin.look`                        | What shows the evidence                                                                                                                                 |
| `admin.others`                      | Whether others can still see what somebody reported                                                                                                     |
| `admin.child-yes`, `admin.child-no` | Only when a child may be in it, after a tap on `admin.look`                                                                                             |
| `admin.evidence`                    | What was shared                                                                                                                                         |
| `admin.open`, `admin.closed`        | Letting it be seen, only after a look, and keeping it closed. While `isStillOpen`: leaving it open, or closing it for everybody, both only after a look |
| `admin.whose`, `admin.because`      | Asking whose it is, and each reason. Only for a child or an order                                                                                       |
| `admin.done`, `admin.back`          | Seen once it was decided, also when the list can't be loaded after it, and back to all that waits                                                       |
| `admin.leave`                       | Stopping                                                                                                                                                |

Talking to Anvaya, at `/talk`. In web-grey it leads to the ordinary pages, and sends nothing itself:

| Step                                                                                                                 | On what                                                                                         |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `talking.open`                                                                                                       | From home to it, once there is somebody to talk to                                              |
| `talking.with-a-yes`                                                                                                 | Beside the question about AI: that a yes would open it                                          |
| `talking.ai-yes`, `talking.ai-no`                                                                                    | Their answer about AI, which comes first for whoever has not said yes                           |
| `talking.press`, `talking.stop`                                                                                      | The one big button, which has the other name while it listens                                   |
| `talking.ready`, `talking.greeting`, `talking.opening`, `talking.listening`, `talking.thinking`, `talking.answering` | What is going on, in words below the button. One of them is always there                        |
| `talking.says`                                                                                                       | What Anvaya answered, in words                                                                  |
| `talking.go`                                                                                                         | To the page for the person it understood, to ask them or to write to them                       |
| `talking.choose`                                                                                                     | Each person, when it could be more than one                                                     |
| `talking.thing`                                                                                                      | Each new thing they asked for, to open it                                                       |
| `talking.news`, `talking.ask`, `talking.write`                                                                       | The ordinary ways: home, asking and writing. Also when it understood nothing, or when it is off |
| `talking.trouble`, `talking.off`                                                                                     | Why it did not work, and that there is nobody to talk to now                                    |

The globe, on any page:

| Step              | On what                                                                  |
| ----------------- | ------------------------------------------------------------------------ |
| `language.open`   | Optional. What opens the list. Left out while there is only one language |
| `language.choose` | Each language, by its own name                                           |

The name of a field may be on the field itself, or on what is around it.

`data-needs-backend="..."` marks something that is drawn and that the backend can't do yet. Its value says what the screen needs, in plain words, and becomes an issue. Such a thing never pretends to work.

#### Four more stories

`integrate-it` also films these, once a design has them. Until then nothing is wrong: the comment only says "not there yet". Whoever has to be in the family already comes in by themselves. These are the steps in their order, those in brackets may be missing. Write the names out in the code, because they are looked for in what is built.

| Story                                                      | The steps, in the order they are played                                                                                                                                                                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Arjun changes his mind**, from home                      | `me.open`, `just-me.open`, `memory.open`, `memory.title`, `memory.words`, (`memory.year`), `memory.keep`, which opens the memory. There `thing.circle`, `calm.warning`, `calm.share`, `calm.opens`, `calm.stop`, `calm.stopped`                                    |
| **Appa lends his voice**, from his home, then from Arjun’s | `me.open`, `voice.open`, `voice.record`, `voice.stop`, `voice.circle`, `voice.promise`, `voice.agree`, `voice.lend`, `voice.lent`. Then `circle.open`, `aloud.open`, (`aloud.is-them`), `aloud.tale`, `aloud.voice`, `aloud.ask`, `aloud.play`, `aloud.made-voice` |
| **Everybody remembers it differently**, the same way       | `circle.open`, `circle.card`, `gathering.add-side`, (`side.write`), `side.words`, `side.send`, (`side.here`), `side.done`. Then `circle.open`, `circle.card`, `gathering.side`                                                                                     |
| **For Kuttima**, from Arjun’s home                         | `circle.open`, `circle.card`, `shelf.choose`, (`shelf.child`), `shelf.title`, `shelf.look`, `shelf.play`, `shelf.put`, `shelf.back`, `child.hand-over`, `view.open`. Then in the child’s hand `view.story`, `view.play`, `view.back`, `view.leave`                 |

### Rules of thumb for a design

- **Import the flows** from `web/src/flows` by a relative path. In `web-grey/src/screens/` that is `'../../../web/src/flows'`.
- **From screen to screen** is the design's own choice. Only `/` and the [addresses below](#addresses-the-backend-already-links-to) are fixed. Whoever goes on to asking takes the person along: `useAsk({ personId, circleId, words })`. From listening, these are `thread.teller.personId`, `thread.circleId` and, for the idea from AI, `nextQuestion`.
- **One hook can be several screens.** `useAsk` covers asking and what comes after sending, at `state.show === 'sent'`.
- **Signed out in the middle:** show your own sign-in form, made with `useSignIn`, on the same page. Its button does `await signIn.signIn(email, password)`, and when `signIn.now().show` is `signed_in` then, it calls `flow.open()` for the whole page, or `flow.signedIn()` when only sending was refused. That sends what they pressed, unless they have changed something since. That needs no effect. What they wrote or recorded is still there. Don't go to another address for it.
- **Nothing slips away from under a finger:** a passkey button and “Forgotten your password?” may appear a moment after the form. What stands below them keeps its place, but can’t be seen or tapped until `isKnown` is true in `useSignIn` and in `useForgotten`. Show it after two seconds in any case. “Sign in” itself is there at once, and nothing that appears later may move it.
- **While `isResting`,** a line of a list may just have moved under a finger, for half a second. The buttons of that page take no tap and no Enter then, but they aren’t `disabled`, or whoever uses a keyboard loses their place: `{...offWhile({ isWorking, isResting })}` on the button does it. Change nothing else, or that would move too.
- **Every page trouble except `signed_out` and `not_found` has a "Try again"** that calls `flow.open()`.
- **Without a story,** at `no_story_yet`, no `listen.*` step has to be there. They come with `story`.
- **`ask.who` may be missing** once somebody is chosen, because there is nothing left to tap. The people may stay on the screen, to choose somebody else.
- **A thing without a name in the tables,** such as "Say it again", "Share" or "Try again", needs none. Don't make one up.
- **While it is `sending`, nothing that goes can change** in `useAsk`, `useSayTo`, `useSide`, `useReplying` and `useTell`, also while it waits for `agree()` or `allowChild()`. So disable what chooses it. At `signed_out`, call `signedIn()` once they are in again, never `send()`: it goes only when nothing was changed since, and otherwise they press "Send" once more.
- **Where a flow gives a promise,** write `void flow.send()`. These give none, so leave `void` out: `close`, `quiet`, `choose`, `write`, `playBack`, `allowAi`, and `recordAgain` in `useAsk`.
- **Look at `check.help` before `check.status`.** When it is true, show where to find help, also at `fine`. It is easy to forget, and it matters most. [Where to find help](#where-to-find-help) has the numbers and the words.
- `shareLink(url, text)` needs both, and says what came of it.

### Words in every language

The globe changes the whole app to another language, before signing in and after. [INTERNATIONAL.md](INTERNATIONAL.md#the-languages-of-the-app) says how the words are made and who checks them.

**1. Write the English so that it can be translated,** in the design's `src/copy/en.ts`:

```ts
import type { Language } from '@anvaya/shared'
import { byPeople, say } from '../../../web/src/flows/say'

export const en = {
  send: 'Send',
  title: say('{from} invites you'),
  people: say({ one: 'Only you', other: '{count} people' }),
  agree: byPeople('I agree. Send it'),
}
/** For whoever translates: who reads a part, and when. */
export const about = { title: 'On the page behind an invitation. They may not know the app yet.' }
/** Languages in which people checked all of `byPeople`. */
export const forLinks: Language[] = []
```

- Whole sentences, never pieces put together: in other languages the order is another one. "You asked Appa" and "Meera asked Appa" are two sentences.
- `byPeople` is for help, consent and the yes to AI with its answers, the check for harm and what is held, privacy, reporting, and what children may do. It takes one sentence or a whole group. A test looks for forgotten ones, but only by a few words.
- What has to say the same in every design stands in [`web/src/flows/same-words`](../web/src/flows/same-words/index.ts): help, consent, privacy, children, reporting, and what the two admins read. So nobody has to check it once more for each design. Put your own words around it, and they come together in one tree: `words.children.open` is yours or the same one, wherever it is written. It throws when a design writes one of them itself.

  ```ts
  import { withSameWords } from '../../../web/src/flows/same-words'
  import { say } from '../../../web/src/flows/say'

  export const en = withSameWords({ ask: { title: 'What would you like to ask?' } })
  // en.ask.title is yours, and en.ask.agree is "I agree. Send it", as everywhere.
  ```

  Change one of them only when its meaning has been decided anew, because it changes in all designs, and its translations have to be checked again.

- A name can be filled in, and never a word such as "post" or "letter": give each its own sentence.

**2. Connect it once,** in `src/copy/index.ts`. A design in `web-grey/` takes `speakIn` from `'../../../web/src/flows'`:

```ts
/// <reference types="vite/client" />
import { speakIn } from '../flows'
import { en, forLinks } from './en'

const ADDRESSES = import.meta.glob<string>('./languages/*.json', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
})
export const { useWords, useLanguage } = speakIn(en, ADDRESSES, forLinks)
```

**3. Take the words in each component,** and never import `en` there: `const words = useWords()`, then `words.send`, `words.title({ from: 'Meera' })` and `words.people({ count: 3 })`. What isn't a component gets them handed in.

- Numbers and lists follow the language by themselves: `words.for({ names: ['Meera', 'Arjun'] })`. For a day or a country, give a function that gets the language of the sentence: `{ day: (tag) => new Intl.DateTimeFormat(tag, { dateStyle: 'long' }).format(at) }`, or `{ country: countryIn('IN') }`. For a day on its own, take `state.tag`.
- A sentence without a translation is English. `state.langs` has the same shape as the words, and says which: `<p lang={langs.agree}>{words.agree}</p>`. Set it at least on whatever stands in `byPeople`, so that a screen reader says it right. That goes for the label of a field too, but not for what somebody types into it. A card can hold both languages: then each sentence has a mark of its own, and one that is translated, inside of one that isn't, needs `langs.done ?? tag`. `tests/unit/grey-says-its-language.test.ts` reads such cards.

**4. Draw the globe,** on every page, also for whoever is signed out and behind a private link. This one has no looks:

```tsx
function Globe() {
  const [{ options, language, loading, isByAi, trouble, words }, flow] = useLanguage()
  if (options.length < 2) return null
  return (
    <details>
      <summary data-step="language.open" aria-label={words.language.choose}>
        🌐 {options.find((one) => one.language === language)?.name}
      </summary>
      {options.map((one) => (
        <button
          key={one.language}
          lang={one.tag}
          aria-pressed={one.language === language}
          disabled={one.language === loading}
          onClick={() => void flow.choose(one.language)}
          data-step="language.choose"
        >
          {one.name}
        </button>
      ))}
      <p>{words.language.alsoStories}</p>
      {isByAi && <p>{words.language.byAi}</p>}
      {trouble && <p role="status">{words.language.trouble[trouble]}</p>}
    </details>
  )
}
```

- Show the name of the language beside the globe, always in its own letters: whoever is lost in the wrong language can read only that.
- While `isByAi`, say that AI translated it. The words are in `web/src/copy/en.ts`.
- At the very top, draw nothing while `isReady` is false, or English flashes first. That is 3 seconds at most.
- **Which language it is, nobody has to tell it.** It listens to the requests. In this order: what was chosen in this tab, then the profile or the private link, then what this phone kept, then the languages of the phone, then English.
- **Choosing also changes `language` in the profile,** and with it the language somebody reads stories in. If the app doesn't have that language yet, such as Marathi, the profile stays as it is. Say so beside the globe, as in the example. A choice behind a private link stays on that phone.
- **Behind a private link** there are only the languages in `forLinks`, because nobody can agree to what they can't read. Otherwise that page is in English, and `options` leaves the others out. The flow sees to it, also when the list is wrong.
- `<html lang>` and `dir` are set. A recording or a half-typed text survives a change, because nothing is loaded again.
- For a new account or person, `state.language` is a good first choice in the field for the language.
- Where a page can be [heard](#appa-answers), the recording stays in the language of the link.

**5. Look for what doesn't fit.** Indian languages are often longer. Type `localStorage.setItem('anvaya.language', 'en-XA')` into the browser's console and load again: every word is now 40% longer. Nobody is offered that. `removeItem` ends it.

### Words for what went wrong

Any design may use these, or better ones that are as plain. The flow's name for it is never shown.

| Where               | Name               | Words                                                                                        |
| ------------------- | ------------------ | -------------------------------------------------------------------------------------------- |
| Anywhere            | `offline`          | No connection. Please try again.                                                             |
|                     | `signed_out`       | You were signed out. Please sign in again.                                                   |
|                     | `not_found`        | This isn't there, or it isn't open to you.                                                   |
|                     | `failed`           | That didn't work. Please try again in a moment.                                              |
| Signing in          | `wrong`            | That email and password don't go together. Please check both.                                |
|                     | `no_passkey`       | No passkey came from this phone. Try again, or use your email and password.                  |
|                     | `too_many_tries`   | Too many wrong tries today. Please come back tomorrow.                                       |
| Asking              | `check_needed`     | [What is shared is checked first](#what-is-shared-is-checked-first), with "I agree. Send it" |
|                     | `too_many_links`   | That's all the private links for today. You can ask them tomorrow, or today if they join.    |
|                     | `links_full`       | Your private links have brought as much as we can keep. You can still ask them if they join. |
|                     | `too_many_files`   | You have sent as much as one can in a day. Try again tomorrow, or write it instead.          |
|                     | `storage_full`     | There is no more room for your recordings. Delete one first, or write it instead.            |
|                     | `too_long`         | That is too long to send. Please record a shorter one.                                       |
|                     | `said_not_them`    | You said that this isn't them, so you can't send them anything private.                      |
|                     | `you_blocked_them` | You have blocked them, so you can't send them anything.                                      |
| Recording           | `tooShort`         | That was too short. Tap once, talk, and tap again.                                           |
|                     | `no_microphone`    | We can't hear you. Allow the microphone for this page, and tap again.                        |
| Playing             | `still_working`    | It takes longer than usual to make the sound ready. Try again in a moment.                   |
|                     | `tap_again`        | Ready. Tap once more to listen.                                                              |
| No words of a story | `waiting`          | The words are being written down. You can listen already.                                    |
|                     | `failed`           | The words couldn't be written down. The recording is all here.                               |
|                     | `daily_limit`      | The words come on another day. You can listen already.                                       |
|                     | `too_long`         | The recording is kept. It is too long to write down.                                         |
|                     | `unknown_length`   | The recording is kept. It can't be written down.                                             |
|                     | `not_allowed`      | Only the voice, without written words.                                                       |

After the words for `held`, `about` can add one sentence: "It sounded as if it was about …, and we are often wrong about that." Say "something sexual" for `sexual`, "a private picture" for `intimate`, "violence" for `violence`, "a threat" for `threats` and "somebody asking for money or secrets" for `fraud`. For anything else, leave the sentence out.

## Addresses the backend already links to

Changing one of these breaks links that people hold. Whatever follows `#` is a secret: read it, then take it out of the address bar.

| Address                 | Opens                                    | Signed in?                 |
| ----------------------- | ---------------------------------------- | -------------------------- |
| `/answer#token`         | One question, for whoever holds the link | No                         |
| `/join#token`           | An invitation                            | No, or yes with an account |
| `/threads/:threadId`    | A question with its story and replies    | Yes                        |
| `/letters/:letterId`    | A letter                                 | Yes                        |
| `/reset-password#token` | Choosing a new password                  | No                         |

## The journeys

### Getting in

`startPasskeyAccount` and `finishPasskeyAccount` need only a name. `signUp` takes an email and password. For an invitation, give the secret from its address to `createClient` as `invitationToken`. `seeInvitation` first shows who invites them, then `join` or `startPasskeyJoin`, and `acceptInvitation` for someone with an account. [API.md](API.md#passkeys) explains passkeys. Offer the passkey first, and the password for those who can't use one. Show a recovery code once, and ask them to write it down.

Opening an account can answer `too_many_tries`, from `signUp`, `startPasskeyAccount` or `finishPasskeyAccount`. Say "Too many new accounts today. Please try again tomorrow." With a good invitation, `join`, `startPasskeyJoin` and `finishPasskeyJoin` answer it only when too many accounts came from the same internet connection. Then say that the invitation is still good, and that it may work now over another connection, such as mobile data.

Without an email, or an email service, `invite` gives back `linkUrl`, once. The inviter passes it on, so show it with a share button. `useInvite` says with `byEmail` whether emails are sent here: ask for one only then, and never make it a must. Whether there is an account with that email isn't said to anybody. Then show `email` large, with `takeBack` after one question: whoever gets it by mistake could join with it. It takes back only the invitation that was just made, also when another has the same name. `takingBack` says how that went. At `not_found` somebody may have joined with it already, so say so and lead to who is in the circle now.

Before anything that can't be undone, and before a change to a way in, ask for a `proof`: `{ password }` or `{ passkey }`. `closeAccount`, `closeCircle`, `startPasskey`, `removePasskey`, `addPassword` and `newRecoveryCode` all take the same one. For a passkey, ask `startProof` first, `for` just that thing.

- `addPassword` also replaces a password. Ask for an email only while `seeWaysIn` says there is no password. Every other phone is signed out: say so first. If the answer has a `recoveryCode`, the old one no longer works: show the new one once.
- "Sign out on my other phones" is `signOutOthers`.
- Removing a passkey ends the recovery code. Offer a new code straight afterwards. Show `recoveryCodeMadeAt`, so that nobody else's code goes unnoticed.
- After `finishPasswordReset` everything else is gone: passkeys, recovery code and every session. Send them to sign in, and then offer a passkey again. `useForgotten` asks for the email, and says `not_offered` while no emails are sent here: then show nothing about it. It never says whether there is an account. `useNewPassword(useSecret())` is for the page behind the link.
- `password_too_long`: "That password is too long. Please choose a shorter one."

### Home

No single request gives the whole screen. `openPage` asks for `seeProfile`, `seeCircles` and `seeNews` together, and `useHome` for `seeTimeline` with `unopened` too: every post, letter and memory that they haven't opened, however old. `seeNews` has only what was said. It asks for that only when home opens and when a change rings, not each time the page looks again. News comes a page at a time, the last to reach them first. With `isWritten`, offer to read it (`Read it now`), and without it to listen (`Listen now`). A question never has it, because AI reads it aloud. `markHeard` takes the `turnId` of the last turn the screen showed them, so a reply that comes while they listen is still new. `seeEnvelopes` has the letters on their way.

For the ring of circles, each one from `seeCircles` has:

- `pinned`, from 1 to 3, or null. The list itself is always oldest first, so put the pinned ones in front by this number.
- `lastArrivedAt`, when the newest thing on that circle's timeline arrived for this person, or null. It is exactly `arrivedAt` of its first entry in `seeCircleTimeline`, and their own things count too.
- `hasNew`, when something on that circle's timeline has `isNew`. It goes once all of that was heard or opened. A letter to them alone is on it as well, and nobody else learns of it.

A post or a memory comes up when somebody replies, and then has `lastReply`. While `isThingNew` is false, only the reply is new: say who replied, and open the page at the reply. When `lastReply` is their own, say nothing of it.

Every entry of a timeline has `isNew`. Call `markSeen` with `{ what: { kind, id } }` once a post, letter or memory was really open on the screen, not when it only went past in a list, and `markHeard` for a conversation, as before. Loading something never marks it. Never show or hint to anybody that somebody has seen something: nobody is told, so there is nothing to show. Nothing from before they came into a circle is new, in `GET /me/news` too. Only what is for them alone waits, such as a question from before they joined.

`pinCircles` takes all of the pinned ones at once, in order. Send the whole list each time, also to take one away. Nobody else is told. For `too_many_circles`, from `startCircle` and `acceptInvitation`, say that they are in as many circles as one person can be, and that leaving one makes room. The invitation stays good.

### Deleting a circle

The app says "delete", and the backend "close". Offer it at the end of "Look after this circle", while `runsIt`.

- **`useDeleteCircle(circleId)`** says in `needs` whether a plain yes is enough, or they have to type the circle's name and prove who they are. With `provesBy: 'password'` ask for the password too. With `passkey` the phone asks them. Then call `remove()`, or `remove({ name, password })`.
- **Say before what will happen,** always all of it, whatever `needs` is, with the sentences of `deleteCircle`: `goes`, `back` with `keptForDays` (or `backAnyTime` when that is null), `ends`, `keeps` and `repliesGo`.
- **At the trouble `has_something`,** something came into it while the page was open, and `needs` has changed. `needs` counts only what they can see themselves. So never say that a circle is empty, nor that something may be hidden from them.
- **At the trouble `not_known`,** the answer got lost, so nobody can say yet whether it is deleted, or back. Asking again looks first, and so does `useDeleteCircle` when the page looks again.
- **At `deleted`,** lead them home. For everybody else who has it open it is `gone`, as usual.
- **`useDeletedCircles()`** lists those that they ran, for their own page. Show `goneForGoodAt` as a day, or nothing when it is null. Ask with `deletedCircles.sure` before `bringBack(id)`, and lead them to the circle once `did.is` is `back`.
- **A post or a memory shared with a deleted circle** still has that circle in `circles`, for its author alone. It isn't among their circles, so show it like one they have left: they can take it out of there, and change it only then (`left_circle`).

### Appa answers

**The most important screen.** He has no account, may be 70, and may hold an old phone.

1. `seeQuestion`, with the link's secret given to `createClient` as `linkToken`. Play the question, and show its words in his language.
2. Record with `web/src/recording/microphone.ts`. Let him listen, and record again.
3. Ask whether Anvaya may write it down and translate it. Choose neither for him. No is a proper answer, and this story is then never sent to AI, whatever he says later.
4. Send through `web/src/recording/outbox.ts`, which keeps the recording on his phone until it has arrived.

[API.md](API.md#answering-from-a-link-then-joining) has what to do when he joins first and sends afterwards.

**He can hear the page itself.** What it always says is recorded once for each language, by AI, and served with the page. So it needs no yes to AI, and no visit costs anything.

- `flow.pageToHear(part)` gives `{ language, hear, byAi }`, or null. At null, show no button. That is so until a fluent reader has checked his language, and while he records. Never read him English instead.
- Show one big button with `hear` on it and `byAi` beside it, both with `lang={language}`. It calls `void flow.hearPage(part)`, and `flow.quiet` while `state.sound.what` is `page`. Keep the round button for the question the largest.
- `part` is `open` on the first page, or `see` for a question without any sound, `talk` before he records, `ask_ai` once he has, and `thanks` at the end.
- It stops by itself when he records, plays something else or sends. A `tap_again` is as for any other sound.
- What he hears has to be what he sees, so take these English sentences from `PAGE_WORDS['en-IN']`. Only names are left out: "to your family" stands for "to Arjun".
- The sentences, and how to check and record them, are in [TO_CHECK.md](../web/src/copy/answer-page/TO_CHECK.md).

### Sending once

`createPost`, `sendLetter`, `createMemory`, `ask`, `startCircle`, `reply` and `sendReply` take a `sendId`, so that pressing "Send" again never sends a second one.

- Make it with `crypto.randomUUID()` when somebody begins to write or record, and keep it beside the draft, also over a reload. Send the same one until an answer comes: at `offline`, `failed`, or after closing the page.
- Any answer that works is the thing they sent, whether it was new or not. Show it as sent.
- Keep the files that are up already, with their ids. Another `mediaId` or `audioId` is other content. Only at `invalid_request` upload them again, and that can keep the `sendId`.
- At `already_sent`, what they sent first did arrive, and they changed something afterwards. Say "This was sent already, as it was before you changed it." Show them the first one, where they can correct it. Never make a new `sendId` by yourself, unless you looked and it isn't there any more. `useTell` does that, since `onlyAsStory` lets in one story at most.
- At `not_found`, it was sent and then deleted, or the circle is gone. Don't send it again by yourself.
- Make a new one for the next thing.

`usePosting`, `useNewMemory`, `useAsk`, `useStartCircle`, `useReplying` and `useTell` do this by themselves. At the trouble `already_sent`, say the sentence above and lead to the circle. For a memory, lead to Just me. For starting a circle, say that it was started with the name from before, and lead to their circles.

- **Only `useTell` keeps something over a reload**, on the phone and under the name of whoever told it. The others keep neither the words nor the `sendId`, so nobody else who uses that phone finds them. When the page was closed before an answer came, the thing may be in the circle already. So go to the circle first when they come back, not to an empty field.
- Two tabs are two things, because somebody pressed "Send" in both. Only a story is one all the same.
- The backend forgets a `sendId` after 30 days, and then the same one makes a second thing. So whoever keeps a draft on the phone longer looks first whether the thing is there. `useTell` does: it opens the conversation, and only offers to send while there is no story. An answer that wasn't sent stays on the phone, spoken or typed, until they delete it or sign out. It goes when they press "sign out", whatever is answered. Once they are signed out, every other open tab of theirs begins anew. Closing the account clears it too. When they are only signed out from elsewhere, it is there again once they are back. No other account sees it. For all this you do nothing.

### Asking, listening and replying

- `startUpload` and `ask`. Only a core member may let someone answer without joining, and the link stops working when they are no longer one. After 10 private links in a day, `ask` answers `too_many_tries`, and `storage_full` once their links brought as much as one may keep. Say that the question can still be asked if the person joins, and after `too_many_tries` also tomorrow. Share `linkUrl` with the phone's own share sheet.
- `seeThread` gives the story and its replies, and `play` an address for the sound that works for 5 minutes, so ask again for each play. **The original always plays**, whatever happened to the AI.
- Until whoever asked says "Yes, that's Appa" with `confirmSpeaker`, only they can hear the story. After it, **the whole circle can**. Say so before they tap. Replies stay between the two.
- `understanding.status` is `waiting` at first. Ask again every few seconds, and stop once it is anything else. With `daily_limit` it goes on by itself on another day. At `too_long`, say that the recording is kept, and too long to write down. At `unknown_length`, say that it is kept, and can't be written down.
- When a turn has `readAloud`, show its `text` and play its `url`: it is the question, or something typed, in this person's own language. An elder who has joined needs it as much as Appa with his link. Mark it as made by AI, with the original one tap away. `asRead(turn)` gives the `text` to show, whether it `isByAi`, and the `original`.
- When `expiresAt` is null although `ask` was `withoutJoining`, they have told their first story already. Say that they need to join now, and offer `invite`.
- Every word has its own moment in the recording. `web/src/listening/play-part.ts` plays just that part, and `keepWord` keeps it. `letWordGo` is for a word that is `mine`, and it stays while anybody else keeps it.
- `seeThreads` lists the questions of a circle, and with `waiting: true` only those without a story yet.
- `renameThread` gives a conversation a title, or takes it away with `null`. Only the two who talk get a `changedAt` in `seeThread`: send it just as it was given, and for `look_again` load the conversation once more. A new title may have a `check` for whoever gave it, and the others read the one before until then.
- `ask` takes `forChildId` as well. Say before that whoever hears the question will see the nickname, and show `forChild` as on a post.
- `seeShow` and `directShow` are for the puppet show, which whoever asked sees first.

#### A question gathers the family

- **One card** for each question, from an entry's `gathering`: the question, who told it, how many `sides`, and `latest` for "Paati added her side". `latest.isSide` says that it is one, and is left out otherwise. Its `kind` is `story` then too, so that an app from before still shows the card. Use the entry's `id` as its key, because the card moves up when something new arrives. Tapping it opens `seeGathering`.
- **"Meera is waiting for you"** when `waitingFor` has the person looking, with `askedBy` of that thread. Show it on the card and above everything inside, however much others have added. For whoever asked it says "Waiting for Appa", with "Ask somebody else" beside it: `handOver`.
- **"Add your side"** under a story: `addSide`, by voice or in writing. The whole circle hears it, so say so, and keep it apart from replying, which stays between two. Hide it before the circle can hear a story. Before a written one goes, `seeSideHint` can say that it sounds like a story of its own. Then offer both, and never stand in the way. Without a hint, just send it.
- **"Start a new story"**: `ask` with `startedFrom`. Show "Started from …" and what it led to only when `startedFrom` and `ledTo` have something. `leaveGathering` makes a side a story of its own, for whoever told it or asked.
- **"Ask one more thing"**, for whoever asked: `ask` with `gatheringId`. Each question waits by itself.

### Looking after a circle

For core members: `changeCircle`, `invite`, `seeInvitations`, `takeBackInvitation`, `changeMember` and `removeMember`. `changeMember` chooses other core members. It also corrects the name, language and city of somebody who hasn't joined, so offer that only while `joined` is false. Everybody can choose what they call somebody, with `callName` in `changeRelationship`, and nobody else sees it. `addMember` adds somebody without an account, such as a second grandparent, to a circle that is there already. They can be asked by a private link like the first. For `circle_full`, there are too many in it.

`seeConsents` has what somebody said yes to, for their settings, and `setConsent` changes the one about AI. Before a no, say what it does: "What AI wrote down, translated and made of your stories will be deleted. Your recordings stay, and so do words somebody kept." After a yes it is made again, which can take a while.

### "Yes, that's them"

When Appa joins a place that was kept for him, each member says for themselves whether it is really him: `changeRelationship`. Until then what is private between the two stays closed, and `said_not_them` says why something can't be sent. Appa is told nothing. Ask kindly, once, where they would look for him, and again when `confirmed` goes back to `waiting`: then his account has taken another person's place.

### What is shared is checked first

Everything that others may see is looked at first, by an AI, also without a yes to AI. **Say so before it happens.** In the form for opening an account, and when joining:

> Before your family sees or hears anything you share, an AI checks it for harmful things. This happens even if you say no to AI for everything else. Then a recording is written down only for this check, and the words are thrown away.

Whoever answers from a private link reads less. The owner decided these words on 26 December 2026:

> Before your family hears it, an AI checks it for harm. For that your words are written down, even if you say no to AI, and then thrown away.

They have to be in sight before he can record. The question and the big button come first, and stay in sight without scrolling on a small phone with large letters. So the words may be on the page before.

- Whoever opens an account agrees by doing so. For somebody from before, sharing answers `check_needed` and nothing is saved. Show the same words, call `agree`, and send it again. `seeAgreement` says since when.
- Sharing mostly answers after a second or two. A thing of one's own with a `check` isn't there for anybody else yet. No `check` means that all is well.
  - `checking`: "Being checked. It appears by itself." Ask again after a few seconds.
  - `waiting`: "We can't check it right now. It appears as soon as we could."
  - `held`: "This stays with you. We weren't sure that it is safe to share." With `about`, say what it was about, kindly, because it is often wrong. Without it, never guess, and never say that somebody may have reported it. Then say, always and in the same words: "If you change it, we look again, but sometimes a person has to look first." Never say that changing it will open it. Offer to change it, to `dispute` it ("Ask a person to look"), or to take it back.
- **`help: true`: show [where to find help](#where-to-find-help), warmly, whatever the status.** Only they are told.
- **Recordings are short at first: 1 minute for a post, a letter, a question or a reply, and 5 minutes for a story told as an answer.** That will grow, so never write these numbers down in the app. `seeLimits` has both as `messageSeconds` and `storySeconds`, and needs no account, so the page behind a private link can ask too. Show the time left, and stop by yourself when it is up. The first `reply` of the person who was asked is their story, and has the longer time. All their others are replies.
- `too_long_to_share` is for a recording or film that is longer all the same, by more than 2 seconds. **Nothing was saved, so keep the recording on the screen** until it was sent some other way, or they delete it. A memory can hold more, up to 9 minutes for each recording or film. A post for oneself isn't measured until it is shared.
- For a film from the phone's library, we read how long it is out of an MP4 or MOV file. A film that is recorded in the browser doesn't say, so there **only the screen keeps it short**. Always stop it there.
- **A story is never refused for its length, and never lost.** One that is too long is kept, and its `check` is `too_long`: "Your story is safe with us. It is longer than we can share for now, so your family can't hear it yet." It still plays for its teller, and opens by itself within a day after longer ones are allowed. Somebody without an account can't look, so say that before they send it.
- `still_working` as an answer to `reply` means that their own story or question in this conversation is still being checked, or is closed. Say "Your story is still being checked. You can write again after that.", and keep what they wrote or recorded on the screen. When its `check` is `held`, say instead that they can write again once they took that story back.
- A picture or film in something whose `check` is `held` is `not_found`, for its author too. Show a grey tile in its place, with the words for `held`, and never as an error.
- A story with a yes to AI is written down before it is checked, so it is `checking` for a minute.
- A new city shows to others once it was checked, like a name. A letter by post counts with it at once.
- A person or a circle may be called "?" until a first name was checked.
- `report` hides something at once. `seeReports` and `takeBackReport` bring it back, but nothing that anybody reported as `child_sexual`: say before that only an admin can open it again. `too_many_tries` is after 10 in a day.
- `block` and `unblock`. Say before: "They won't be told. You still share a circle, and won't see their picture or what they share there." Sending to somebody you blocked is `you_blocked_them`.
- A core member can use `takeOutPost`, `takeOutMemory` and `takeOutStory`. The author keeps it. A story is only hidden there: whoever runs the circle finds it with `seeHiddenStories` and brings it back with `showStoryAgain`. Sharing a post or memory there again is `taken_out`, but its author can ask for it back, and whoever took it out, or an admin, can allow that: see `takenDown` in [the part about children](#children).

### Reporting, blocking, and asking a person

- `useReport({ kind, id })` is for one thing. Put it above whatever loads the thing: once it is reported, the thing is `not_found` for them. **Never say whom it was about, that anybody was told, or what happens to somebody.** "Thank you. You won't see it any more." is enough. Whoever shared it never learns that somebody reported it.
- `needsAdmin` says that an admin has to open it again. Say it before they send what `closesAtOnce(kind, category)`, and when they take it back. One report closes no name and no picture of a person. That somebody's picture is about a child reaches the admins at once, so say there what you say before a threat.
- Names can be reported too: `person` beside each person on the circle's page but never beside themselves, `circle` on the same page, and `thread` for the title of a story. The page to report says which it is, such as "A name or a picture of somebody".
- `useReports` lists them by kind and day only. What was in it stays hidden, so it isn't linked.
- `useBlocking` has everybody in their circles, and whom they blocked. Nobody else ever sees that.
- `useDispute({ kind, id })` asks an admin to look at something of one's own. Offer it while `mayAskSomebody(check)`. Say before, and always all of it: "One of the two people who look after Anvaya then sees or hears this, and nothing else you shared. They also read how often something of yours was held. We tell them whose it is only if a child may be in it, or if the police or a court ask." It is the same for everybody, so that nobody reads from it what was reported. Afterwards load the thing again.
- For the admins, `seeDoubts` has each child of whom somebody said that it isn't theirs, or of whom nobody had said yes for seven days. `somebodySaidNo` says which. Whoever is or ever was in that circle gets nothing of it. It says nothing of the child. `askWhoseDoubt` shows the people, with a reason, and `decideDoubt` lets everybody there see the child or only the parents, with the `version` they saw. An email leads them to `/admin` for these too. In `useAdmin`, `doubts` stand beside the cases, those that wait first. `chooseDoubt(id)` opens one, and then `askWhose` and `decide` are about it. Name nobody on that page before they gave a reason, and say beside the names that whoever said no is never named to anybody. The words are `admin.doubt`, and the first of them goes by `somebodySaidNo`.
- While it is `disputed`: "Somebody will look at it. Until then it stays with you." When an admin let it be seen there is no `check` any more. When it stays closed the `check` is `held` again, with `answered`: `once` means that they can ask once more, `twice` that nobody looks again unless they change it. `answered` is only there for whoever asked, so never show it as something that others did.

### The pages of the admins

- **At `nothing_here`, `/admin` shows exactly what an address shows that isn't there.** Also to whoever is signed out or has no connection, and before we know. Nothing links to it, and no words about it are shown before `door`.
- Evidence is there only after `look()`. For `why: 'child'` ask a second time, and then call `look(true)`. Each look is written down, so say so.
- Keep evidence out of the address, the title, `localStorage` and any cache. The flow forgets it after a decision, after 15 minutes, and when the page is put away.
- `reasons` says what was found and by whom. The one who decides can add a reason of their own, one of `DecisionReason`, with `decide(…, reason)` and `shut(…, reason)`. It is only written down for the two of them: say so, and never make them give one.
- After `look_again` the flow has loaded the case anew. Show the trouble, and what `one.decision` says by now: the other admin may have decided meanwhile.
- **Closing an account or a circle:** `closableFor(one)` says what to offer. Say what it does to the family before they tap, and ask a second time:
  - An account: they are signed out everywhere and can't come in, and links that they sent stop. Once it is open again they sign in as before, with their password or passkey. What they shared stays where it is.
  - A circle, and there may be more than one for the same thing: everybody is taken out at once. Nothing is deleted.
  - `now` can be undone by either of them, with `openAgain(of)`. After it, `opened_again` means only that this case no longer keeps it closed, so don't say that it is open. `good` can't, once the other admin has asked for the same. Until then `closures` says `waits_for_the_other_admin`, and it is closed for now.
- **An order:** `beginOrder()`, then `takeOrder(thingAt(address))`. `thingAt` reads the address of what the order names, also the one of the page to report it, `/report?turn=…`. It closes for everybody at once, wherever the same file is. Say that, and ask a second time. `not_possible` means that there is no such thing, or that nobody else ever saw it.
- **The records:** `seeRecords()` has what both did, the last first. `by` is `me` or the other one. `choose(caseId)` opens what a line is about, which is how something decided long ago is found again. Lines about something of their own aren't there.
- No name and no words belong into any list. A case about a name shows it after a tap like everything else.

### Where to find help

The owner decided the numbers and the words on 26 December 2026. The numbers are data, in `shared/src/contacts.json`. **Never write a number, a contact address or a link to a helpline into a design:** a test looks for them. [INTERNATIONAL.md](INTERNATIONAL.md) says how to add a country.

It is shown in two places:

1. **A small card, `check.help`,** wherever `check.help` is true. `helpFor(HOME_COUNTRY, forChild)` says what goes where.
   - Always in sight: the first sentence, and beneath it in one row the two buttons that call, from `first`. They are Tele-MANAS and the emergency number, or Childline and the emergency number for something of a child's (`forChild`) and in a child's profile. Each is a `help.call`.
   - Then the line "More ways to get help", `help.more`. It is closed at first and opens the rest: `more`, with what each is for, and "Not in India?". Take `<details>`, or a `<button>` with `aria-expanded`, so that it works with a keyboard and a screen reader. A line in `more` without `phones` has its number in sight already.
   - Closed, it takes at most about a quarter of a phone of 360 by 640. With large letters the two buttons may stand beneath each other.
2. **A quiet line, `help.need`,** "Need help?", always there for everybody, in the profile, the menu, or above or below every page, also for whoever is signed out. It is there before anything has loaded, and once opened it stays open whatever comes in: in grey it stands above the page, not in it. It opens the same with every number, from `everyHelpline(HOME_COUNTRY)`. Nothing sets it off.

For both:

- Each line has an `id`, a `name` and its `phones`. A tap calls one: `href={callAddress(phone)}`. Give it a label with `digitByDigit(phone)`, so that a screen reader doesn't say "fourteen thousand".
- `name` is null for the emergency number, because that is another word in each language. What each one is for is in your copy file too, under its `id`.
- Never guess where somebody is. Beneath the numbers comes "Not in India?" with a link to `CONTACTS.helplineDirectory`. Open it with `rel="noreferrer"`. For a country that has none, only that link is shown.
- They come with the app, so they are there without a connection. Send nothing and count nothing about who saw, opened or tapped them. So open them in place and not at an address of their own, because a page that is loaded again asks our server for its address.
- No diagnosis, no alarm, no red. Nothing has to be tapped away before they can go on.

These are the words, also in `web/src/copy/en.ts`. Another language shows them in English until a fluent reader has checked its own, and never a machine's:

> If something is hard right now, you don't have to be alone with it.
>
> _More ways to get help_
>
> Here is somebody who listens.
>
> **Tele-MANAS:** Free, day and night. You can talk about anything that weighs on you.
> **Emergency:** When somebody is in danger now.
> **Childline:** For children. Free, day and night.
>
> **Not in India?** Find somebody to talk to in your country. If you are in danger, call the emergency number where you are.

### Pictures, videos and voices

`startMedia` gives an address, the phone sends the file there, and `finishMedia` says that it arrived. Then `seeMedia` until it is `ready`: before that, nothing can be made with it, and `createPost` answers `invalid_request`. The backend first takes out hidden details, such as where a picture was taken. `web/src/recording/put-file.ts` sends a file.

### Timelines and posts

`seeTimeline` is one person's own, across all their circles. `seeCircleTimeline` is one circle's. Both come a page at a time and have an end. `createPost` with no circles is private. `sharePost` shows it to one circle, and `unsharePost` takes that back. A post can be spoken or handwritten too: use `startLetterDraft` as for a letter, and give `createPost` the `draftId`. Both take `from` and `to` as days, for a calendar. With `order: 'happened'`, something from "1974" is found on any day of that year. Going on with `before`, send the same days again.

`seePosts` lists one's own. With `private: true` it has only what nobody else sees, and so does `seeMemories`. `changePost` corrects the words, the date, or which child it is for. When a post is `changed`, say so, though nobody can say when. For `left_circle`, offer to take it out of the circles they are no longer in, with `unsharePost`: those in its `circles` that `seeCircles` doesn't have. `changeMemory` and `unshareMemory` go the same way.

`happened` may be only a year, or a month. Show just what is known.

### Sharing calmly

`seePostSharing` and `seeMemorySharing` give all that a warning needs. Show it before every `sharePost` and `shareMemory`:

> **Share this with Raman family?** Arjun, Meera and Paati will see it. It is about a child. It opens at 10:42, and until then you can stop it. Whoever has seen it can remember it or take a picture of it.

- Send the `mark` back with the yes. For `look_again`, somebody has joined, or the thing has changed: ask for it again and show it once more. Never send the yes again by yourself.
- When `opensAt` is null, it opens at once. Leave that sentence out, and say so.
- A post, letter or question for a child waits too, though it was made straight into a circle. Say so beside the button.
- A thing of one's own with `waits` isn't there for anybody else yet: "Opens at 10:42" with a large "Stop it", which is `unsharePost`, `unshareMemory`, `takeBackLetter` for a letter with `opensAt`, or `deleteTurn` for a question with `opensAt`. Say "Stopped. Nobody saw it." When less than ten seconds are left, say only "Taken back.", since it may just have opened.
- For a private link to a question for a child, say "It opens at 10:42. Send it after that." Before, it is `link_unusable`, as if there were none.
- Say before a change that it begins the ten minutes anew. When a post comes to be for a child, their own memories with it in them wait anew too.
- "Just for me" on something from a circle is `createMemory` with that one thing and no circles. Say that it is gone from there too when its owner takes it back. When nothing is left in it, say "What was here is gone.", and offer to delete it.

In `web/src/flows` this is:

| Where                     | What opens later                                   | Stopping it                                               |
| ------------------------- | -------------------------------------------------- | --------------------------------------------------------- |
| `usePosting`, at `shared` | `waits` of each of the `things`                    | `stopSharing(id)`, and then its `stopping`                |
| `useAsk`, at `sent`       | `opensAt`                                          | `stopQuestion()`, and then `stopped`, or else `stopping`  |
| `useThing`                | `waits` of a post or memory, `opensAt` of a letter | `share(circleId, null)` or `takeAway()`, and then `doing` |
| `useGathering`            | `opensAt` of a question                            | `stopQuestion(turnId)`, and then `doing`                  |
| `useListen`               | `question.opensAt`                                 | `stopQuestion()`, and then `stopped`, or else `stopping`  |

Show the time once, such as "Opens at 10:42", and never let it tick. The flows look again by themselves, and then it is open. At `too_late`, say that it has opened already. Until it is open, no title says that it is shared or that somebody has it.

### Taking away at once

Every open screen asks `seeChanges`. First ask without `since`, and only then for what the screen shows, so that nothing falls in between. Send each `next` back.

**With the hooks of `web/src/flows` you do nothing for this.** All open flows share one live line, `truePage`. It begins once somebody is signed in, and ends when they sign out, when a child holds the phone, when it is somebody else, and while the page is hidden.

- What is taken back goes by itself: a timeline has it no longer, and a page of its own is `gone`. Show it as it is, without a word of your own about the connection or the line.
- After a minute without any answer, a flow is `loading` and then `offline`, and back by itself. Somebody's own post stays, since they may be writing in it. A memory doesn't, because what others wrote can be in it. **So keep what somebody types or records in a flow, such as `useSide`, `useTell` or the `draft` of `useThing`, or in `useKept(name, start)`, which is a `useState` that outlives its page (put it back to its start once it was sent, or it is there again), and never inside what is shown only at `ready`.**
- Flows that only somebody themselves can change, such as `useProfile`, don't hear of it.
- A new flow that shows what others shared has `kept`, from `createPage` or `createLooking`. `useFlow` does the rest.
- **What somebody began to say belongs to them alone.** When somebody else is here, `useFlow` begins every flow anew, and nothing of the old one can be sent. It also says with everything it sends whom the page is for. If somebody else has signed in on another page, the backend does nothing, and the page begins anew. You do nothing for that. Whoever builds without the hooks sends it as [docs/API.md](API.md#who-the-page-is-for) says. For what is typed into a page itself, give the page `useWhoIsHere()` as its `key`, except where `isAnybodys(pathname)`: see `TheirPlace` in `web-grey/src/app.tsx`. A new flow where somebody types or records gets a line in `tests/integration/theirs-alone.test.ts`. Only coming in, and a private link, use `useAnybodys`.

`createTruePage` in `web/src/changes/true-page.ts` stands on `createKeepUp` and `connectLine` beside it. For whoever builds without the hooks, this is what they do:

- With `live: true`, open the live line: a `WebSocket` to `/api/v1/me/live`, without anything in its address. For each `ring`, ask at once. Send `ping` every 20 seconds, and when no `pong` comes back, close it.
- While the line is open, ask every 60 seconds anyway. Without it, every `askAgainInSeconds`. Always ask at once when the line opens, and when the screen comes back to the front or online. A hidden screen asks nothing and has no line.
- When the line closes, connect again after a pause that grows from 1 second to a minute, each a little different, or all phones would come at once. After 4401 ask first. After 4408 don't connect again.
- **When in doubt, cover.** When neither an answer nor a sign of life on the line has come for 60 seconds, cover what others shared: "No connection. This comes back as soon as there is one." A recording that is playing may come to its end. Uncover only after `seeChanges` has answered.
- For each thing in `gone`, take it off the screen and out of memory in the same moment, without a word about why. Stop it if it plays, take `src` away from every `audio`, `video` and `img` that showed it, call `load()`, and forget its address. Also when it is inside something else, such as a memory.
- With `startAnew`, drop everything that others shared, and ask for it again.
- With `hasNew`, ask again for what the screen shows. Say "Something new", and don't move what somebody is reading.
- `sign_in_required` means: drop everything, and show signing in.
- **A file's address can end before its time.** When something stops loading, ask `seeMedia` or `play` once more. Only `not_found` means that it is gone.
- **Keep nothing private on the phone:** not in storage, not in a service worker, not in the page that "back" brings up again. On `pagehide`, empty the media elements. When `pageshow` says `persisted`, cover everything until `seeChanges` has answered.
- A phone in a child's hand asks `seeChildStories` every 10 seconds while a story is open, and drops one that is no longer there.

### Letters

- `sendLetter` goes `now`, by `post`, or `at` a time. By post it takes days, as it really would between the two cities. For `city_needed`, ask where those people live.
- Until it lands, the other person gets an envelope from `seeEnvelopes`: who it is from, and nothing of what is in it. Its sender can still use `takeBackLetter`, also after its day while it waits for their "Yes, that's them".
- `startLetterDraft` writes down a spoken letter, or types out a handwritten page. The writer always checks the words first. Keep the picture of the page next to them. Offer it for a page only while `seeLimits` has `typesOutPages`, which the posting flow says as `typesOutPages`. Without it a page goes as a picture. When they take out the voice or the page, but keep the words, give `createPost` or `sendLetter` the `textFrom` instead of the `draftId`, until the field is empty: `usePosting` does it by itself.
- `readLetterIn` asks for a translation, and `seeLetterIn` says how it is going. Show the original beside it, because AI can get a person wrong.

### Memories

`createMemory` gathers posts, stories, letters and files under one title. It starts private, and `shareMemory` shows it to a circle. Everyone sees only what they could open anyway. When `someForOthers` is true, say that there is more they can't see, and not what. Where there is nothing to show, its owner reads `thing.empty` and everybody else `thing.nothingForYou`, whatever the reason. `changeMemory` needs the `changedAt` they were shown. For `look_again`, it was changed on another phone meanwhile: show it as it is now, and never send the old list again by itself.

For a new title alone, `renameMemory` is enough. It takes `memoryId` and `title`, and gives back the memory. Until the new title was looked at, others may not see the memory. When it waits to open, the ten minutes begin anew. A memory with something for a child in it waits everywhere again, also where others could already see it. Take over the new `changedAt`, or the next `changeMemory` is `look_again`.

A memory's card can lead to a conversation: `threadId` is for `seeThread`. When it is null, open the memory itself, and say nothing about it. It is another one for somebody who can't hear the first story, and it can go when a story is hidden, so take it from the newest answer.

### A story in someone's voice

- `lendVoice` is the only way to say yes. Show every promise in `VOICE_PROMISES`, and record a new sample for it. [API.md](API.md#lending-a-voice) has the steps. `takeVoiceBack` deletes the sample and everything read with it, so say so first.
- `seeTales` lists the tales on our shelf, and `seeVoices` whose voice may be used in a circle. Show only what it gives, and don't hint at anybody else.
- `askForReading`, then `seeReading` until it is `ready`. If nobody lent the voice, it comes in the standard one. Always show that AI made it, and whose voice it copies.
- For a member who is `invited`, ask "Is this really Appa?" before offering his voice.

### Who am I here

- Right after somebody has joined, ask `seeMyTag`. `useSuggestedIn` finds the circle for you, or none, and then go on as before. With a suggestion, show "Arjun says you are Meera's grandfather. Is that right?", and send it back with `setMyTag` for a yes. They can say something else, or nothing.
- Everybody in the circle sees `tag` on a member. It has `words`, or `of` and `what`, which each screen says in its own language: "Meera's dad", "மீராவின் அப்பா". Without `of`, only "grandfather". Never show it in another circle, and never guess one.
- `callName` is what I call somebody and only I see it. Where there is one, show it first, and the tag below.
- A tag can name a child only where the child is allowed, also for the child's own parents. For `child_not_allowed_here`, offer `allowChild` first, and say that everybody in this circle will read the nickname. After a no of either parent, "Kuttima's dad" is only "dad".

### Children

A child has no account. A core member keeps a profile for their own child, chooses the stories, and hands over the phone. Nobody else but a second parent ever sees the profile. Others see the nickname where the child is allowed, and on what a parent posts or sends for the child.

- `seeChildren` lists the children they look after, and `seeChild` is one of them. Its `circleId` is only for older pages, and may lead nowhere. Go by `seeChildCircles`. `useChildren` has them, with `homes`, the circles where they may make a profile. `useChild` changes and removes one. Without `homes`, don't offer a new one, but say that somebody who runs a circle can make it.
- `createChild` takes a nickname and an age group, once they have said that they are the parent or guardian. Ask for nothing else. For `children_full` they keep 12 profiles already, the most there can be, so offer to remove one. `removeChild` deletes everything kept for the child.
- A child is in no circle at first. `seeChildCircles` says where they are allowed and whose yes is missing, and `allowChild` is this parent's own yes. Say first that everybody there will see the nickname and who the parents are. `keepChildOut` stops showing the nickname and what was posted for the child in that circle at once, and nothing comes back by itself after a new yes. `places.sure` says so in words that can be used as they are. Never write that a child is "in" a circle or taken out of it: a child has no account, and is only shown there. Never write that the other parent said no: we only know that a yes is missing.
- `allowChild` is for everybody who is in the circle now. Whoever comes later, or comes back, sees nothing of the child until every parent there has said yes. `seeNewcomers` has them for the parents, `letNewcomerSee` is the yes, and `keepFromNewcomer` is "not now", which nobody hears of. Never write to anybody but a parent that something is hidden. "Yes, that's them" about somebody who joined as Paati also brings back this parent's yes to that place, so ask that first (`isUnconfirmed`).
- For `child_not_allowed_here`, offer `allowChild`. For `circle_without_children`, say that this circle has no children in it.
- `askParent` asks somebody to look after the child too. They find it with `seeParentRequests`. Show the child's nickname, who asks, and each circle with a switch that is off. `becomeParent` sends those they switched on. One with `isClosed` is closed for now by an admin: the child doesn't go from there when it stays off, but waits for their answer. Without a `name`, say "a circle that is closed for now". `stepBack` is the no, and also how a parent stops. For `last_parent`, offer `removeChild`, and for `not_only_parent` offer `stepBack`.
- Others see a child in a circle only once somebody there has said whose it is. Where both parents are and have said yes, that is enough. Where `parentIs` is `to_ask`, ask first who looks after the child. "Another parent or guardian and I" leads to `askParent`, and "I look after them alone" to `askWhoseChild`. Keep what they choose nowhere, and tell nobody. If the other parent isn't in that circle, offer `askWhoseChild` too. While they were asked and haven't answered, say that their yes is enough as well. Say before that this person will read the nickname, whatever they answer. They find it with `seeWhoseChild`, and `answerWhoseChild` is a yes or a no, once. Thank them in the same words for both, and never tell the parent that somebody said no: `parentIs` stays `asked`.
- `seeCircleChildren` shows the children of a circle, "with Meera". They aren't in the list of members.
- **The flows for it.** Several circles or two parents show only where there are any. For one parent in one circle it is one tap, as before:
  - `newChildFrom(state.data, circleId)` is what a new profile begins with: the circle they come from is chosen, or their only one. Pass it on to `make`, as `allowedIn`, with what they changed. Say beside the button "Everybody in Raman family will see the nickname." At `not_allowed_yet` the profile is there, but a yes didn't arrive: the child's page shows that.
  - `useChildCircles(childId)` has `places`, each with what it `is`. `allowed`. `waits_for_me`: "Meera has said yes. The child is there once you say yes too." `waits_for_other`: "It waits for Meera's yes." `out`. `without_children`: nothing to press. When `amIn` is false, only the other parent is in that circle: show its name, never as a link. `allow` and `keepOut` change this parent's own yes.
  - Each of the `places` says in `parentIs` whether others see the child there. `known`: write nothing. `to_ask`: offer `askWhoseChild(circleId, personId)` with `mayBeAsked`, in the same step as the yes to that circle. With `isOtherThere` both parents are there and have said yes, and somebody else has to confirm it all the same, because somebody was asked there before. Say `whose.other.thisTime`, and never why. `asked`: "Suresh has been asked." With nobody in `asked` it was the other parent who asked, so say "Somebody has been asked." `nobody_to_ask`: nothing to press. `from_before`: others see the child, so ask calmly or not at all.
  - `useWhoseChild` is for whoever is asked, on the home: `questions`, `answer(id, isTheirs)`, and then `isAnswered`. The words stand in `same-words` as `children.whose` and `children.places.whose`.
  - `other` is the second parent, who may not have answered yet: "Meera has been asked." Without one, `mayAsk` has whom to ask, and `askParent` asks. Say before that they decide as much as this one then, that the child goes from every circle they don't say yes to, and that nobody can put them out again.
  - `useParentRequests` is for whoever is asked. `useHome` has the same as `parentRequests`, because they may never have opened `/children`. Begin with every circle off, and say that the child goes from those that stay off. Keep what they tick with `tick(request, …)`, and read it with `tickedOn(page, request)`: it outlasts a minute without a connection, and nobody else finds it. At `look_again` it was taken back or has changed.
  - `useSomebodyNew()` is for the home and `useSomebodyNew(circleId)` for the circle's page: one card for each new person, with everything that is asked about them. Show at most three on the home, and the others behind "More people are new". One answer, and nobody asks again. When only half of it arrives, the card stays, and still says what a yes opens. Say that they see the child only when `did.is` is `yes` and `waitsFor` is empty. With `sent` only their answer about the child has surely arrived, so only say thanks. The same goes for `useNewHere`. While `useSomebodyNew` waits for another parent, it looks by itself, and `did` changes once that yes is there. Keep room for the longest of these sentences (`waited` has the names from before), so that no button moves.
    - `isKept`: they took a kept place. Say `kept`. `children`: those who are hidden from them, all named together. Say `not` and `means`.
    - `answer(key, what)`. With both: `yes` ("Yes, and Suresh may see Kuttima"), `only_them` ("Yes, but not Kuttima yet"), `not_them`. Only `isKept`: `yes` ("Yes, that's Suresh"), `not_them`. Only `children`: `yes` ("Let Suresh see Kuttima"), `not_now`. Nothing is chosen beforehand. Wait with the page until this is there, so that no card pushes in where another button just was. The flow sends the answer about the child first.
    - `did` says what to write afterwards: `done` or `waits` after a yes about a child, `doneOnceKnown` for those in `notKnown`, `closed` after `not_them`, else `thanks`. It is there although the card is gone. `useHome` has the cards as `newPeople`, so that they can stand there from the beginning.
  - `useNewHere(childId)` is for the child's page, where a parent can choose for each child. The page waits for it too. Each `person` has the name that the parent calls them. `asks` are the questions to show, one at a time: "Ravi is new in Raman family. Ravi can't see Kuttima here yet.", with `letSee` and `notNow`. Say what a yes means (`means`). `did` says afterwards about whom it was and whose yes is still missing. Without `isChildKnown` nobody but the parents sees the child there yet, so say `newHere.doneOnceKnown` then, and never that they see the child now. `others` belong on the child's page beside the circle: whoever got a "not now", with the yes still to press, whoever waits for the other parent, whoever they have yet to confirm, and, where `person` is null, that somebody new is in a circle they aren't in, where the other parent decides. The words are in `newHere`.
  - `usePosting` and `useAsk` say `child_not_allowed`, with `notAllowed`: for each circle whether `needsMyYes`, and who else it `waitsFor`. `allowChild()` is their yes, and then it goes. When whoever is asked came after the yes, `isNew` is them: then say "Suresh can't see Kuttima here yet.", and `allowChild()` lets this one person see the child. With `isUnconfirmed` nobody there has said yet whose child it is: say so, and lead to the child's page, where they can ask somebody. Without `needsMyYes` there is nothing to press, but they can choose another circle, or nobody.
  - `useMyTag(circleId)` is who they are in one circle. `agree()` is yes to what was suggested. A child in `children` that isn't `isKnownHere` can't be named there: the server says `child_not_allowed_here` until every parent has said yes. For one of theirs offer `allowChild(id)` first, and say that everybody there will read the nickname. At `child_not_allowed` the other parent's yes is still missing. `useInvite` takes a suggestion as a second thing: `invite(who, tag)`.
  - `useCircle` has the `children` of a circle. For a core member, `takeOffTag(personId)` takes off what somebody is called there. Ask once before, and don't offer it to others: they can report it. `tagOff` says how it went, and for whom.
  - `callThem(personId, typed)` keeps what they call somebody, and an empty one takes it away. The others in the circle don't see it, but whoever opens a private link from them is greeted with it, so say both. `correct(personId, { name, language })` gets only what was changed. It is for a core member, and only while `joined` is false. `named` says for whom it was, which of the two, and how it went.
- **"Not right for my child", and "Take it out of this circle".** A parent can take somebody else's post or memory out where their child is allowed, and whoever runs the circle can too. Both are no report. Keep "Something is wrong here" beside them, and never write that anybody did something wrong. The words are in `takenDown`, the same for every design. For people it is always "take out".
  - `useTakingDown(what, circleIds)` goes on somebody else's post or memory. `circleIds` is where the page shows it: the one circle of a timeline, or `Entry.circles`. Its own page doesn't know, so take them along in the address, as `/posts/:id?in=…` does in grey. Offer it only when `places` isn't empty, ask once, and then `take(circleId, since)`. Where you ask, offer `why` to choose from, `child` only for a parent, with nothing chosen before. It is never needed. Keep it on that page: `take` doesn't get it, and it belongs in no request, address, log or storage. After `unsafe` say `alsoReport` once it is out, beside the way to report it, and never send a report by itself. Somebody who runs the circle where their child is may do both, so that circle is in `places` twice: offer both beside each other. `since` says which words to use: `child` for "Not right for my child", `runs` for "Take it out of this circle".
  - `useHidingStory(turnId, circle)` hides somebody else's story in its circle, with the same `places` and `take`. Offer it when `members` says they run the circle. It loads nothing, so it is there at once and nothing below it moves. The words are `takenDown.story`: `hide`, `stays` and `shownAgain`.
  - The author's own post or memory has `takenDown`, one line for each circle. Show it on the thing: with `mayReturn` they can share it there again, and otherwise the words are `takenDown.mine`: "Somebody here would rather not have this in the circle." Say `againWithout` in place of `again` when there is no picture or film in it. **Never write that a parent or a child is behind it:** they may not know that there is one. It is the same line when whoever runs the circle took it out. Sharing it anyway is `taken_out`. A letter to everyone there with the same picture has the same line for its sender, because nobody can open it.
  - `useTakenDown()` lists what they took out. Where a line has `mayOpen`, offer `openIt(id)`, "Open it first", and show `opened` in that line. It goes by itself when it may not be seen any more, so stop what plays then. Without `mayOpen` show nothing, and don't say why. Its author has to read `takenDown.mine.beforeThem` beside "Ask them", before they tap it.
  - `useShowingMine(turnId, circleId)` is the same `showAgain()` for one's own story, for a teller who runs the circle too. It loads nothing.
  - `useHiddenStories(circleId)` lists the stories hidden in a circle, a page at a time (`more`), on "Look after this circle", only while `runsIt`: whose each is and of which day, never what is in it. `showAgain(turnId)` is for anybody who runs the circle, whoever hid it. It leaves everything else that closes a story as it is.
  - Whoever told a hidden story has `isHiddenHere` on it: say `story.mine`, and with `whomToContact(members, me)` who can show it again, with a way to write to each. Never who hid it. When they run the circle too, offer `story.show` instead. Nobody else has `isHiddenHere`, not even whoever asked. So say "Everybody in the circle can hear this story" only where `part.isHeardByAll` is true.
  - `whatToAsk(line)` says what to offer them, and `useAskingBack(line.id)` asks. Say before `askAdmins` that a person sees this one thing. Load the thing again afterwards. At the trouble `changed`, it isn't as it was when it was taken out, so an admin wouldn't see what they are asked about.
  - `useTakenDown` lists the posts and memories they took out, and `letItBack(id)` is their yes. With `isAskedFor` its author asks for it. With `adminsLetItBack` the same button only puts the line away. A reply has `isReply`: it stands there again by itself, so say `allowReply` and `adminsReply` instead. Every line stays in its place until the page is opened again: at `isOver`, show it as it was, with its button off. Something new still comes in above.
- `previewForChild`, with a title the adult writes, gives the story exactly as the child will get it, and a `mark`. Show it, then send the same title and mark with `putOnShelf`. For `look_again`, something has changed: show it once more. For `not_for_children`, say that only a story told by voice, by someone confirmed, and judged gentle can go there.
- `seeShelf` is the adult's list. A story whose `isOpen` is false has changed, and the child can't open it. A new name for whoever told it is such a change too, also when the adult only calls them something else. Offer the preview again.
- `createPost` and `sendLetter` take `forChildId`, for a child too small to use a phone. The adult stays the writer. Say before they share it that everyone who sees it will see the nickname. Show `forChild` as "for Kuttima" beside the writer's name, never in its place. `seeChildPosts` lists the posts for one child.
- `usePosting` and `useAsk` have `children` and `forChild`, and `chooseChild(id)` or `chooseChild(null)`. Start them with `childId` from a child's page, at `/post?child=...` and `/ask?child=...`. Beside the button, say who reads the nickname, and that it waits ten minutes before it opens. `useChildPosts` has what they shared for one child, and `more()`.
- `usePreview(childId, turnId)` shows exactly what the child gets. With `leavesFilesOut`, photos came with the story and don't go along: say so with `shelf.onlyVoice`, at `shelf.only-voice`. `put()` does nothing until the parent has heard all of it, and after `look_again` they hear the new one first. While `gettingReady`, its sound is being made ready: say so, and it goes on by itself. `useShelf(childId)` has what is on the shelf. One that isn't open has changed: offer to look at it again.
- While `useChildsPhone()` is true, show only `useChildView()`, at every address, also after the page is loaded anew. Every other request answers `child_view_open`. On the shelf, `gettingReady` is the story they tapped whose sound is being made ready. Show that card as opening. It opens by itself. `sceneAt(scenes, atMs, ofMs)` says which puppets belong to what is heard.
- Writing down a child's recording with `startLetterDraft` sends it to Sarvam. Do it only when the adult asks, and say so. Posting the recording as it is sends it nowhere.
- `openChildView` hands this phone over. Say first that leaving takes their password or passkey. For `way_in_needed` they have neither, so offer to add one.
- **For how long.** `useHandOver(childId)` has `chosen`, which begins with this parent's last choice for this child. It is null the first time: ask, and choose none for them. Show the four of `TimeLimit.options` as one choice, then `choose(limit)` and `give()`. Offer `give` only once something is chosen. The words are `view.before.howLong`.
- **Good night.** At `good_night`, `useChildView` shows the words of `night`: calm, with no countdown before it, nothing about more time, and nothing to tap but a small `night.adult`, which calls `leave()`. A story that plays when the time ends goes on to its end, and then it comes by itself. When a parent ends it from another phone, it comes at once. Show nobody `secondsLeft`.
- **From another phone.** `useChildPhones(childId)` is for the child's page. `openOn` has each of this parent's own phones that is in the child's view, with `until` or null. While it is empty and `isEnded` is false, show nothing. `end()` ends it on all of them, and after `isEnded` say `phones.ended`.
- In the child's view only `seeChildView` (whose shelf it is), `seeChildStories` (the shelf), `seeChildStory`, `startLeavingChildView` and `leaveChildView` work. Everything else answers `child_view_open`. That can come on any page, also after a reload, and always means: show the child's view.
- Show one thing at a time. No counts, no "next", and nothing that starts by itself.
- `scenes` is the puppet show, and is empty when none was approved. Mark it as an alpha feature. The recording plays either way. Show a scene from its `startMs` until the next one's, by the time that the recording has reached. The first may begin later than the recording. Without a `startMs`, let the child turn the scenes by hand.
- `leaveChildView` takes the adult's password or passkey. For a passkey, ask `startLeavingChildView` first, as [API.md](API.md#a-childs-view) explains. After ten wrong passwords it is `too_many_tries` until the next day. A passkey still works, and so does removing the profile from another phone.
- If the profile is removed meanwhile, the answer is `sign_in_required`. The phone is signed out.

### The voice helper

One large button on the home screen, for anybody who finds screens hard. Whatever it does can also be done without it. [API.md](API.md#the-voice-helper) has every step.

- **For now it sends nothing.** `useHelper` never records a message, though the requests below can. It gives `offer`: whom or what it understood, for a tap that opens the ordinary page. Never open one without a tap. `useHelperThere` is for the way to it: `yes` shows it, at `needs_yes` say beside the question about AI that there could be one, and at `no` show nothing. To leave the helper out of a design, leave out that way and the page.
- `press` is the one big button. The first press says hello and then listens, and a press while it speaks listens at once. Show each of `is` differently, and `says` large. At `ways`, `trouble` or `off`, offer the ordinary pages. At `may_we`, ask for the yes to AI, and say that the voice goes to Sarvam.
- `seeHelper` says whether to show the button. Only somebody who has said yes to AI gets it. `needsYes` says that only this yes is missing.
- `startHelper` opens a conversation, for 10 minutes on this phone. Show `says` and play `speech`, if there is any.
- `web/src/helper/listening.ts` listens after a press, until the next press or a silence. Always show that it is listening. Never listen while something plays.
- `tellHelper` sends what they said, recorded, chose or tapped. `wants` says what to show next.
- At `recording`, `says` may name the wrong person, or they may not have wanted a message at all. So beside the button that records the message, keep the helper's own button, to say something else, and a way to close it. None of these needs a recording first. The two buttons must look different: what is recorded as the message is never listened to as a request, so a "no, stop" said there becomes the message. The same goes for `choice`: they can say something else instead of tapping a name.
- At `yes`, play their own recording back, and show who it is for with a large yes and a large no. Nothing goes without one of those, or a spoken yes.
- When `open` has something, open it as if they had tapped it. The helper may have misunderstood, and marks nothing as heard. So call `markHeard` only once they have really listened, never because it was opened.
- For `helper_unavailable`, or when `wants` is `nothing`, go back to the ordinary buttons.
- `endHelper` when they close it.

## What changed on 25 December 2026

All of it in `/v1`, before anybody used it. The types in `shared/` have it already, so `npm run typecheck` shows what a screen still has to change. An empty "Before" means that it is new.

| Request                                                                                                                             | Before                                                               | Now                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **What is new**                                                                                                                     |                                                                      |                                                                                                                                                                                                                  |
| `markHeard`                                                                                                                         | `DELETE /me/news/:threadId`, for the whole thread                    | `PUT /me/news/:threadId` with `{ turnId }`, the last turn the screen showed them                                                                                                                                 |
| `seeNews`                                                                                                                           | `createdAt`, when it was said                                        | `arrivedAt`, when it reached this person. The list goes by that too                                                                                                                                              |
| `seeNews`                                                                                                                           | `from` is a name or null                                             | `from` is `{ personId, name }`                                                                                                                                                                                   |
| **Who somebody is**                                                                                                                 |                                                                      |                                                                                                                                                                                                                  |
| `seeThread`, `seeThreads`, and `thread` from `ask`                                                                                  | `askedBy` is an id                                                   | `askedBy` is `{ personId, name }`                                                                                                                                                                                |
| The same three                                                                                                                      | `tellerId`                                                           | `teller`, as `{ personId, name }`                                                                                                                                                                                |
| A turn: `reply`, `confirmSpeaker`, and `turns` in a thread                                                                          | `authorId`                                                           | `author`, as `{ personId, name }`                                                                                                                                                                                |
| A member: `seeCircle`, `seeCircles`, `seeMembers`, `seeMember`, `startCircle`, `changeCircle`, `changeMember`, `changeRelationship` | `invitedBy` is an id or null                                         | `invitedBy` is `{ personId, name }` or null. Null as well once whoever invited them has left                                                                                                                     |
| `author` of a post, `owner` of a memory, `askedBy` and `voice.person` of a reading, `invitedBy` in `seeInvitations`, `seeVoices`    | `name` is always text                                                | The type now says that `name` can be null, as everywhere else                                                                                                                                                    |
| **In the listener's language**                                                                                                      |                                                                      |                                                                                                                                                                                                                  |
| A turn: `ask`, `reply`, `confirmSpeaker`, and `turns` in a thread. Also a question in `seeThreads`                                  |                                                                      | New: `readAloud`, as `{ text, url, expiresAt }` or null. Only for whoever it was said to                                                                                                                         |
| The same turns, when they were typed                                                                                                | `understanding` has a `status` for everybody                         | Null for everybody but whoever it was said to                                                                                                                                                                    |
| `startLetterDraft`, `seeLetterDraft`, `readLetterIn`, `seeLetterIn`                                                                 | `status` is `working` while it is being made                         | `waiting`, as everywhere else                                                                                                                                                                                    |
| **Memories**                                                                                                                        |                                                                      |                                                                                                                                                                                                                  |
| `seeMemory`, `createMemory`, `changeMemory`                                                                                         |                                                                      | New in the answer: `changedAt`. Null for everyone but its owner                                                                                                                                                  |
| `changeMemory`                                                                                                                      | `title`, `text`, `happened`, `things`                                | Also needs `changedAt`, just as it was given. `look_again` when it has changed since                                                                                                                             |
| `changeMemory`                                                                                                                      |                                                                      | `things` may be left out. Then what is in it stays. What its owner can't open just now always stays, and no answer says so                                                                                       |
| `changeMemory`, `changePost`                                                                                                        |                                                                      | New refusal `left_circle`: it is still shared with a circle its owner is no longer in                                                                                                                            |
| **For a child**                                                                                                                     |                                                                      |                                                                                                                                                                                                                  |
| `sendLetter`, `createPost`, `changePost`                                                                                            |                                                                      | New, and may be left out: `forChildId`. In `changePost`, null takes it away                                                                                                                                      |
| Letters, envelopes and posts, wherever they are shown                                                                               |                                                                      | New: `forChild`, as `{ name, childId }`. `childId` is only for the adult                                                                                                                                         |
| `seeChildPosts`                                                                                                                     |                                                                      | New: `GET /children/:childId/posts`                                                                                                                                                                              |
| **Written by hand, or spoken**                                                                                                      |                                                                      |                                                                                                                                                                                                                  |
| `createPost`                                                                                                                        |                                                                      | New, and may be left out: `draftId`                                                                                                                                                                              |
| `sendLetter`, `createPost`                                                                                                          |                                                                      | New, and may be left out: `textFrom`                                                                                                                                                                             |
| Posts, wherever they are shown                                                                                                      |                                                                      | New: `textFrom`                                                                                                                                                                                                  |
| **Ways in**                                                                                                                         |                                                                      |                                                                                                                                                                                                                  |
| `closeAccount`                                                                                                                      | `{ password }` or `{ passkey }`                                      | `{ proof }`, with one of the two inside                                                                                                                                                                          |
| `closeCircle`                                                                                                                       | `{ name }`                                                           | `{ name, proof }`, or neither when there is nothing in it. New refusal `circle_not_empty`                                                                                                                        |
| `startProof`                                                                                                                        |                                                                      | `for` can also be `close_circle`                                                                                                                                                                                 |
| `addPassword`                                                                                                                       | Only for an account without a password. Needs `email`, answers `204` | Also replaces a password, and then takes no `email`. Answers `200` with `{ recoveryCode }`, which can be null. `proof` can also be `{ recoveryCode }`                                                            |
| `seeWaysIn`                                                                                                                         |                                                                      | New: `recoveryCodeMadeAt`                                                                                                                                                                                        |
| `signOutOthers`                                                                                                                     |                                                                      | New: `DELETE /sessions`                                                                                                                                                                                          |
| `finishPasswordReset`                                                                                                               | Signs out every phone                                                | Also ends every passkey and the recovery code                                                                                                                                                                    |
| Choosing a password                                                                                                                 | Up to 128 characters                                                 | Up to 72 bytes. New refusal `password_too_long`                                                                                                                                                                  |
| Choosing a name, for anybody or a circle                                                                                            | Any text                                                             | No web address and no new line: `invalid_request`                                                                                                                                                                |
| `invite`                                                                                                                            |                                                                      | New: `invitationId`. Can be `too_many_tries`, after 30 in a day                                                                                                                                                  |
| `join`                                                                                                                              |                                                                      | Can be `wrong_credentials` or `too_many_tries`, exactly as `signIn`                                                                                                                                              |
| **Circles at home**                                                                                                                 |                                                                      |                                                                                                                                                                                                                  |
| `seeCircles`                                                                                                                        |                                                                      | New for each: `pinned`, `lastArrivedAt` and `hasNew`                                                                                                                                                             |
| `pinCircles`                                                                                                                        |                                                                      | New: `PUT /me/pinned-circles` with `{ circleIds }`                                                                                                                                                               |
| `markSeen`                                                                                                                          |                                                                      | New: `PUT /me/seen` with `{ what: { kind, id } }`                                                                                                                                                                |
| `seeTimeline`, `seeCircleTimeline`                                                                                                  |                                                                      | New for each entry: `isNew`, and `lastReply` when somebody replied                                                                                                                                               |
| `addToJustMe`, `takeOutOfJustMe`, `seeTimeline`                                                                                     |                                                                      | New: `PUT /me/just-me/things` with `{ what: { kind, id } }`, `DELETE /me/just-me/things/:kind/:id`, and `justMe` for what stands there. `inJustMe` on a post, letter, memory and turn, for nobody but themselves |
| `startCircle`, `acceptInvitation`                                                                                                   |                                                                      | New refusal `too_many_circles`                                                                                                                                                                                   |
| `seeClosure`, `seeClosedCircles`, `bringCircleBack`                                                                                 |                                                                      | New: `GET` and `DELETE /circles/:circleId/closure`, and `GET /me/closed-circles`                                                                                                                                 |
| **A question gathers the family**                                                                                                   |                                                                      |                                                                                                                                                                                                                  |
| `seeTimeline`, `seeCircleTimeline`                                                                                                  | A question, its story and each reply are an entry each               | One entry, with `gathering`                                                                                                                                                                                      |
| `seeThread`, `seeNews`                                                                                                              |                                                                      | New, and left out unless it is a side: `sideOf`                                                                                                                                                                  |
| `seeNews`                                                                                                                           |                                                                      | New, and left out unless a story, side or reply was typed: `isWritten`                                                                                                                                           |
| `ask`                                                                                                                               |                                                                      | New, and may be left out: `gatheringId` or `startedFrom`                                                                                                                                                         |
| `seeThreads` with `waiting`                                                                                                         | Without a story                                                      | Also without anybody else asked instead                                                                                                                                                                          |
| **Every list and refusal**                                                                                                          |                                                                      |                                                                                                                                                                                                                  |
| `createPost`, `sendLetter`, `createMemory`, `ask`, `startCircle`                                                                    | `201`                                                                | New, and may be left out: `sendId`. The same again is `200`. New refusal `already_sent`                                                                                                                          |
| A `kind` that the app doesn't know                                                                                                  | The whole answer was `internal`                                      | The client leaves that one out, and gives the rest                                                                                                                                                               |
| A refusal that the app doesn't know                                                                                                 | `internal`                                                           | The client gives the nearest it knows, by the status                                                                                                                                                             |

## The design

The design is ArunaSivaram's. Its files go in `docs/design/`. It decides how things look, their order, and the words. SPEC.md and the contract decide what they do. When the two disagree, bring it up in an issue. Don't quietly pick one.

These differ from the first design, because they changed while it was being made:

| In the first design                           | What the backend does                                                   |
| --------------------------------------------- | ----------------------------------------------------------------------- |
| A story stays between two people              | The circle hears it, once whoever asked has said who is speaking        |
| A code by email signs people in               | A passkey, or an email and password                                     |
| Appa's link comes by WhatsApp                 | He gets a link, sent any way the family likes                           |
| A child asks, and a parent ticks each message | A child sees only what a parent has put on their shelf. Asking can wait |
| Each person has two languages                 | One each                                                                |
| Relationships, such as "Meera's mother"       | Only what each person is called, such as "Paati". May be added          |
| Private entries on a page of their own        | Just me: `seeTimeline` with `justMe`                                    |
| One tap saves a story                         | `createMemory` with one thing in it. A shorter way may be added         |

## Tests for screens

Tests come first here too. Put the logic in plain files and test it in `tests/unit/`. What needs the real backend goes in `tests/integration/` or `tests/behaviour/`, with the real router: `tests/behaviour/stage-08-come-back.test.ts` shows how. What only a real browser can show goes in `tests/browser/`, which `npm run test:browser` runs. It isn't part of `npm run verify`.

`tests/browser/family-week-*.test.ts` are a family’s week, in chapters: several phones, one backend, and days that go by. Everybody opens Anvaya once, or taps a link that somebody sent them, and then only taps. Only the admin opens `/admin` by its address, because nothing leads there on purpose. Nothing is asked of the backend, but for the id of that admin, which the settings need. So a chapter fails when nothing leads to a page. Every design has to pass all chapters whose pages it has: `DESIGN=web-lamp npm run test:browser -- family-week`. So what they tap isn’t optional, whatever the tables above say. Only the voice helper’s chapter, `family-week-helper.test.ts`, is just for a design with “Talk to Anvaya”. `web-lamp` can’t pass yet, because it has no `go.home`, `go.circles` or `circles.start-another`. With `PHOTOS=folder` it keeps how each phone looks at the end of each chapter.

Then try it on a real iPhone and a real Android phone. Phones allow the microphone and passkeys only on a secure address, so that part waits until the site is live.
