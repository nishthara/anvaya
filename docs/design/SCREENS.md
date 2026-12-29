# Screens

What each screen looks like, and which requests it uses. Checked against `main` on 26 December 2026.

[FRONTEND.md](../FRONTEND.md) explains the requests, and `SPEC.md` and the contract decide what they do. This folder decides how things look, their order and the words. When they disagree, follow the backend and open an issue.

Open `prototype/index.html` in a browser and press **Open the sample family as Meera**. It is one throwaway file with pretend data. Copy how it looks, never its code.

## Look

- Calm. One decision on a screen. Design for a phone first.
- Light theme only. Georgia for headings, the system font for everything else.
- Colours: ink `#133e36`, soft ink `#426157`, paper `#faf8f0`, card `#fffefb`, pale green `#e8f0e9`, line `#e1e1d6`, sand `#f4f1e6`.
- Clay `#b24d27` is for the one thing that needs attention.
- Memory dots: family `#c25a2e`, My Cocoon `#4a6fa5`. A key under the calendar names both.
- Corners: 23px on cards, 14px on buttons. No badges or gradients. A shadow only on the menu of the + button.
- Touch targets of 48px or more, and body text of 16px or more.
- Tamil and Hindi need a line height of about 1.8, and no tight letter spacing.

## Words on screen

| Say                                      | For                                                          |
| ---------------------------------------- | ------------------------------------------------------------ |
| Circle                                   | A circle. Never "group" or "family account"                  |
| Just me                                  | The way to My Cocoon: the face in the middle, and the bar    |
| Admin, User                              | `core`, `member`                                             |
| My Cocoon                                | Someone's own private posts                                  |
| Shared Memories                          | Memories shared with a circle                                |
| Save to Shared Memories                  | `createMemory` with the story in it, shared with that circle |
| Every family has a story. Ask for yours. | The line under the greeting on the home page                 |

## The bar

Three places, always at the bottom: **Home**, a round **+**, and **Just me**. The + opens three choices: Ask a question, Add today's memory, New circle. It is hidden while recording, on forms, and in the child's view.

## Home

From top to bottom. On a laptop, 1 and 2 are on the left and the rest on the right.

1. **The news in one line**, such as "Kamala Paati has answered". With no news, the greeting and the line under it.
2. **The ring.** Your own face is in the middle, called "Just me", and opens My Cocoon. Your circles sit on a dashed ring round it, each with up to three faces and its name. A clay dot means something new. There are six places at most:
   - up to five circles, and then "New circle"
   - six circles fill it
   - with more, the first five and then "+2, All 7", which opens Your circles.
3. **One dark card** with the one thing that matters most now. The first of these that exists: something to answer or hear, a question sent in the last hour ("We'll tell you when there's an answer"), or a memory from this day in another year. Otherwise "That's all for today." More things waiting are behind one line under the card.
4. **Shared Memories**, newest first, with the date beside each. A card says who and in which circle, the title, and what is in it: "2 people added a side, 1 photo".
5. **The Calendar button** opens the month above the list, with coloured dots. Tapping a day shows only that day. My Cocoon pages show here too, in blue, only to their owner.

On a phone, once the ring has scrolled away, the circles stay at the top as a row.

| Part               | Requests                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| The ring           | `seeCircles`                                                                                            |
| The dark card      | `seeNews`, and `seeThreads` with `waiting: true` for questions to answer                                |
| The list, calendar | `seeTimeline`, ordered by `happened`. Keep `memory` entries, and `post` entries. A private post is blue |

- Load pages until the month on screen is covered. Say when more is loading.
- Give every memory a full date when it is made, or it can't be placed on a day. Something with only a year or a month goes in a line above the list, not on a day.

## Your circles

- A search that finds a circle by its name, or by somebody in it.
- "Pin up to 3, and they always stay in the same place at home." Pinned circles come first on the ring, in the order they were pinned. Then those with something new, then the latest.
- Each row: the faces, the name, the last day something happened, how many people, and the pin.

The backend doesn't keep pins. Until it does, keep them on the phone, and say nothing about other devices.

## A circle

- **Faces**, or **Family tree**. Faces come first.
- Under each face: the name, and how they are related. "Here you are Diya's amma", with **Change**, chooses whose words are used: Diya's paati is your own amma.
- Tapping a face opens the conversation. After six people, "+2 Everybody". Admins see **Add** and **Manage circle**.
- "Diya may be seen here" is only on her own parent's page. Nobody else may know that the profile exists.
- Under the faces, this circle's memories.

**The backend doesn't know yet how people are related.** Until it does, show only the name this person uses for them (`callName`), and leave out the tree, "Here you are" and Change. No lines, because a guessed relationship is worse than none. The order and lines of the tree are worked out in the functions `rows` and `wires`, and the words in `kin`.

## Conversation

One page for each question, at `/threads/:threadId`.

- **The title** is at the top with a pencil beside it. It starts as "Kamala Paati tells Diya a story", and can be changed at any time.
- Then the question, the story and the replies, with Listen on each, and "See the original words" when it was translated.
- Before confirming who is speaking, say that the whole circle will be able to hear it.
- **Add to this story**: Voice, Photos and Video, on every conversation that has an answer, and on its memory.
- Under the story: **Save to Shared Memories**, and the words "Everyone in Our family will see it under this title."
- Once saved, the button becomes "In Shared Memories" and opens the memory.

**Who can add.** The two people, and anyone either of them asks to join in. Everybody else in the circle can only look and listen, so they don't see the buttons.

**Adding.** Voice opens the recorder. Photos and Video open the phone's own chooser, up to 10 photos at a time. Then a page to check them, take one out, and write a line. People can remove what they added themselves. Once the story is in Shared Memories, the buttons say "Everyone in Our family can see what you add."

**With a child.** When somebody else adds something to a story that Diya can see, it is closed to her until her parent has looked again.

**What the backend does today:**

| To add            | Today                                                                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Voice, by the two | Works: `reply` with a recording. Only the two of them hear it, also when the story is shared                                       |
| Photos and video  | Not in a conversation: a turn is words or a recording. They work in the memory of whoever made it, as things of theirs in `things` |
| A third person    | Not yet                                                                                                                            |

So build Voice in the conversation now, and Photos and Video in the memory for its owner. The rest waits for the issue "API: Photos, videos and more people in a story".

**How the title works.** A question has no title of its own in the backend. Changing the title makes a private memory with `createMemory`: that title, the story in `things`, the day it was told in `happened`, and no circles. Saving is then `shareMemory`. Renaming later is `changeMemory`, which needs everything sent again. Only whoever made the memory can rename it, so show the pencil only to them once it exists.

## Shared Memories

They have no page of their own. All of them are on the home page, and each circle's on its own page, from `seeCircleMemories`. Opening one shows the story, everything people added, and "Add to this story" for those who can.

## Ask

1. Choose a person. People are listed under each circle.
2. **Who is asking?** "Me", or one of their own children. Shown only to someone with a child's profile.
3. Choose a suggested question, or say or type your own.
4. Send, then share the link.

**When a child is asking**, the adult types or chooses the question. Never open the microphone, because Anvaya doesn't record a child to ask. The question goes from the adult with the child's nickname in its words: "Diya asks: What did you play when you were my age?" Say before sending that the circle will see the nickname.

## Appa answers

The most important screen. The prototype doesn't have it.

1. "Arjun has a question for you." One large button plays it, with the words underneath in his language.
2. One large microphone. While recording it becomes a stop button and shows the time.
3. He can listen, or record again.
4. "May Anvaya write this down and translate it, so Arjun can understand?" **Yes**, or **No, just send my voice**. Neither is chosen for him.
5. "Arjun can hear you now." Nothing else to do. Then, quietly, an offer to join.

One thing at a time, large enough to read at arm's length. `SPEC.md` says every instruction is also spoken. The backend reads only the question aloud, so agree how to do the rest. A few short recordings in each language would be simplest.

## My Cocoon

A private journal, from `seePosts`. Not in a child's view.

- "Add today's memory" opens "How was your day?" with one large microphone, and "Type instead".
- A spoken entry is written down with `startLetterDraft`. The writer checks the words, and can add pictures.
- Every entry says "Only you", or "Shared with" and the circle names. Sharing is `sharePost`, one circle at a time.
- `happened` is today, with the full date.
- Leave out the prototype's title and "thought to keep" for now. A post has neither.

## Children

| Prototype                    | Build                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| Diya in the family tree      | Only on her own parent's page, from `seeChildren`. Nobody else may know that the profile exists |
| Tick or cross under a story  | "Show this to Diya?" opens the preview from `previewForChild`. Yes is `putOnShelf`              |
| PIN to go back to the parent | `leaveChildView`, with the adult's password or passkey                                          |
| Stories for you              | `seeChildStories`, one large card at a time                                                     |

Ask for a nickname and an age group, not an age. When a story can't go on the shelf, say why in plain words.

## Every screen needs

Loading, empty, offline, signed out, not found, waiting for AI, and failed. The original recording plays in all of them. Mark what AI wrote, translated or spoke.

## In the prototype, but not to build now

- A code by email. Use a passkey, or an email and password.
- A second language for each person, and the switch at the top.
- Asking a third person to join a conversation. The design is ready, and it needs the backend first.
- "I understand" and "I didn't follow". A reply does the job.
- Sharing a Cocoon page with the title and thought.
