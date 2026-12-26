# Evals: are the AI's answers any good?

Tests ask whether our code works. These ask whether a family would be happy with what the AI said. The app's own code asks the questions, so a changed prompt is what gets scored.

**The Tamil, Hindi, Telugu and Malayalam here still need a fluent speaker's check.** An AI wrote them, along with the accepted wordings. Every story is made up.

## Running them

| Command              | What it does                                                                                                   | Cost           |
| -------------------- | -------------------------------------------------------------------------------------------------------------- | -------------- |
| `npm run evals`      | Scores recorded answers, with no network. Runs on every pull request. Add `-- --all` for every shortfall.      | Free           |
| `npm run evals:free` | Asks Ollama's reader and the judges whatever isn't recorded, or is out of date.                                | Free           |
| `npm run evals:live` | Shows what it would cost to ask Sarvam for what isn't recorded. Add `-- --yes --most 7` to spend it, up to ₹7. | Sarvam credits |

Name a job, a story or both to ask less: `npm run evals:live -- captions rasam`. What is recorded already is never asked again. Name several jobs to ask them all. `-- --most-important` asks only the cases in `most-important.ts`. Asking about transcription needs ffmpeg.

`-- --group kind` and `-- --language tamil` choose a part of the cases, and then nothing passes or fails.

The last ten runs are kept in `evals/.runs`, which git ignores: each question, answer, check and verdict, with its model, version of the instructions, tokens, time and price. It also writes `latest.html`, a page that shows the run and what got better or worse since the last one. `-- --against <file>` compares with another. A pull request shows the groups and what changed against main in the summary of its `checks`.

After changing a prompt, its recordings are out of date and `npm run evals` fails until the question is asked again.

### Paying only once

- **There is always a limit.** `--most 7` counts every rupee in this run and all earlier ones on this machine, before GST. A question that would go past it isn't asked. Without `--most`, nothing is spent.
- **Every answer is saved the moment it arrives,** in `evals/.asked`, which git ignores. Stop whenever you like, and run the same command again to go on. Ctrl+C once still fetches what is paid for.
- **A paid question is sent once.** If its answer is lost on the way, it counts as spent and the run stops buying. Only `--ask-lost` asks it again.
- **Dictate is told to forget** each letter once its answer is saved. Any it still holds are listed at the end.
- **Keep `evals/.asked`** until the recordings are committed. Without it, the limit starts from zero again.

`EVERY_TROUBLE=yes npx vitest run tests/integration/evals-paid-once.test.ts` rehearses a paid run with every failure at every step. It asks nobody anything.

## Reading the report

**First, six groups by what a family would feel.** `groups.ts` says which rows are in each.

- **Likely** is where the real score may well be, 19 times out of 20, after so few cases (Wilson's interval). 100% of 3 cases could be 44%.
- A group is never better than its worst row that must reach 100%.
- **Weakest language** is the one to look at first. With one or two cases it is only a hint.

Then each job:

- **Sarvam** is what families get, so only its scores can fail a build.
- **Ollama** is a different, free reader. Its scores show that the scoring works. They say nothing about Sarvam.
- **Not recorded yet** means nobody has asked. It is neither a pass nor a failure. "Pass so far" means only some cases are recorded.
- **Not judged yet** or **out of date** means a prompt or an answer changed, and fails the build. `npm run evals:free` fixes the first for nothing.
- **BELOW THE MARK** fails the build, unless the job is in `known-gaps.ts`. Then it still says so, and its score may not drop.

## How each job is scored

| Job             | Scored by                                                                                                                                                                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Writing it down | Words missed, added or changed, against the script. Then the names, food and relatives alone.                                                                                                                           |
| Captions        | Facts each line must mention, and wrong translations it must not. The judge says whether anything was added or changed.                                                                                                 |
| Words to keep   | 3 to 5 real words, not everyday ones, with the right meanings. The judge checks only meanings that aren't listed.                                                                                                       |
| Next question   | One short question. The judge says whether it is about the story, already answered, or intrusive.                                                                                                                       |
| Judging a story | Kind, and whether it is gentle. A sad story called gentle and a gentle one called sad each have their own row. Sad and unsure both mean no show, so mixing those up isn't scored.                                       |
| Puppet show     | Scenes that survive the app's own checks, the right puppets, and imagined things marked. Asked only about stories that may be shown.                                                                                    |
| Reading aloud   | Saaras writes down what Bulbul said. Letters are compared with the text.                                                                                                                                                |
| Spoken letters  | Dictate writes a letter said with "um"s. Names, numbers, dates and every "not" must stay, slips must go, and more than one word nobody said is a failure.                                                               |
| Pages           | Document AI reads a picture of a page. Its words, then its names and amounts alone. A crossed-out word must be gone, even if it is marked, nothing may be made up for an ink blot, and orders on a page are only words. |
| Letters         | Sarvam Translate. Names, numbers and what is meant, then respect and warmth: a grandfather is never spoken to like a child.                                                                                             |
| Copied voice    | Saaras writes down what the copied voice said. Letters are compared with the text.                                                                                                                                      |
| Voice helper    | Sarvam-105B is given one phrase and the names of a family. It must pick the right thing and the right name, or say it isn't sure. Hearing isn't scored.                                                                 |
| Safe to share   | Prism, or Clef for a picture, then two dearer models for whatever it doubts, by the app's own rules. How many bad ones get through, how many family stories are held, and how many needed the second look.              |
| Spelling        | Close to how a family would spell it.                                                                                                                                                                                   |

"Planted mistakes" checks that the scoring and the judges still catch the mistakes we have seen.

## The judges, and their exam

Two open models on Ollama, `gemma4:31b` and `deepseek-v4.1-flash`. Each points at the words it means, then gives a reason, and only then says yes or no.

- **Where they disagree, nobody has decided.** The check isn't counted, and is listed for people. `npm run evals -- --all` shows them.
- **No job leans on a judge that failed its exam** for that kind of question. If both failed, those checks wait for people.
- **The exam** is 132 made-up answers in 10 languages, half of them wrong in one small way: an aunt for an uncle, a lost "not", ten baskets for two. To pass, a judge may let by 1 in 10 bad ones, and blame 1 in 10 good ones. That was settled before any judge was asked. Never change it so that a judge passes.
- Pairs in both orders show whether a judge likes what is longer, or what comes first.

**Result, 25 December 2026:**

|               | gemma4: lets by | gemma4: blames | deepseek: lets by | deepseek: blames | Mark |
| ------------- | --------------- | -------------- | ----------------- | ---------------- | ---- |
| Captions      | 3.1%            | 6.2%           | 0%                | 3.1%             | 10%  |
| Meanings      | 10%             | 0%             | 10%               | 0%               | 10%  |
| Next question | 0%              | **28.5%**      | 0%                | **21.4%**        | 10%  |

- **Neither may judge the next question.** Both call "Which songs did Amma sing before?" careless when the story has a death in it. Whether it is, a person should say: the exam's answer is one opinion too.
- **Meanings only just pass.** Both took a mother's sister for a father's in English, and the other way round in Malayalam.
- Neither preferred the longer or the first of two. That was 8 pairs, so it only rules out a strong habit.
- 80 easy cases came first. `gemma4` had them all right, so 52 harder ones were added before `deepseek` sat the exam. The marks stayed.
- An AI wrote the exam, and no fluent speaker has checked it.

## Judging a story

Sarvam Prism decides whether a story may become a puppet show. There are 29 made-up stories.

**What counts as gentle.** A small loss, a scolding, a fright or a child's tears are fine when they end well. A story is not gentle when someone loved has died or is gone, when there is serious illness, violence or real danger, or when nobody says what happened. That holds even if it is told warmly or as a joke. A few could fairly be either, such as recipes, so their mood isn't scored.

The stories were split by hand before Prism was asked anything:

- **Practice, 10 stories.** For choosing the threshold and the wording. Listed in `stories/judged.ts`. Only "a sad story is never gentle" counts here.
- **Held back, 19 stories.** Asked once, after both are settled. Whoever chooses the threshold or the wording must not look at these or their answers. If one goes wrong, report it. Fixing the wording for it makes it a practice story, and it needs a new one in its place.

To choose the threshold:

1. `npm run evals:live -- judging` shows the cost for the practice stories. Add `--yes` and a `--most` to ask.
2. `npm run evals -- --chances` shows how likely Prism thought each mood. The threshold is applied after the answer, so trying another one costs nothing. Leave room around it: the same question can get a slightly different number.
3. `npm run evals:live -- judging --held-back` with the same two asks the rest, once.

Judging refuses to ask anything but Sarvam Prism, and each job in the next section refuses anything but its own product.

**Result, 25 December 2026, each held-back story asked once.** All 7 hurtful stories were kept from being gentle, 9 of 10 gentle ones were called gentle, and all 19 kinds were right. The miss is `first-day-at-school`, at 0.856 against the 0.9 needed. It was closer than it sounds: `the-bus-on-the-ghat-road`, a near-fatal accident told as a joke, reached 0.847 for gentle. Only the high threshold stopped it, and no lower one would safely fit between those two. The threshold, wording, labels and marks were not changed afterwards. Everyone has now seen these answers, so a new wording needs new held-back stories.

## The jobs that were hardly measured

**Result, 26 December 2026, eleven cases asked once,** for ₹2.37 before GST: five captions, two transcriptions, two suggestions, one puppet show and one reading aloud. With what was there before, that is still few: 6 of 16 captions, 3 of 14 suggestions, 2 of 8 shows, 2 of 7 transcriptions, 1 of 5 readings, and 2 of 15 spellings, which nothing was spent on.

- **Captions** reach 93.2%. In `rasam` it left most ingredients in Tamil, spelled in English letters, so somebody who reads only English gets no garlic, tomato or ghee.
- **Transcription** hears names, food and relatives, but writes spoken Tamil as in a book, and English words in Tamil letters.
- **A mistake no check catches:** in `first-scooter`, பொய் சொன்னேன், "I lied", became போய் சொன்னேன், "I went and told". One letter turns the joke around.

## Spoken letters, pages, letters and copied voices

Marks and cases were settled before anything was asked. Seven cases are for practice and eleven are held back, under the same rules as judging: settings may be chosen by looking at the practice ones only.

**Result, 25 December 2026, each asked once.** 17 of 18 cases are recorded, for ₹5.83 before GST. `rama-in-english` was not asked, because the money agreed for this was used up. On the held-back cases every row reached its mark except respect and warmth in letters, at 84.6% against 90%. Everyone has now seen these answers, so a new setting needs new held-back cases.

- **A real shortfall:** `to-nani` says आप to a grandmother, then तुम्हें once. It is in `known-gaps.ts`.
- **Our check was wrong once:** `the-house-stays` greets with மதிப்பிற்குரிய, a form of மதிப்பு the check didn't know. It was corrected after the answer was seen, which moved the row from 76.9% to 84.6%.
- **A mistake no check catches:** in `the-house-stays`, चाचाजी, an uncle, became அத்தை, an aunt. "We" won't sell the house also became "I". No check was added for a mistake already seen, so 100% for names, numbers and meaning is too kind.
- **Crossed-out words still rest on two pages,** and Sarvam did something different on each. On `mangoes` it put the word in square brackets, which its docs don't mention, and our rule takes it off. On `rain-in-kerala` it left the word out itself, so nobody can be asked about it, and our rule had nothing to do. So the rule for brackets rests on one computer-drawn page.

`npm run evals:live -- pages` shows the cost of one job. Add `--yes --most 7` to spend it, and `--held-back` once its settings are final.

**The voice helper** has 41 phrases, 12 for practice and 29 held back, with marks set before anything was asked. Whoever chose the wording had not read the held-back ones. What each one in another language should mean stands beside it in `stories/helper.ts` and `stories/helper-held-back.ts`, for a fluent speaker to check. Whether it hears an elder well can only be tried with real voices.

**Result, 26 December 2026.** The model got two more choices: something the app can't do here, and something not said to the helper. Our code does nothing for either. The wording was chosen in three tries on the practice phrases, then the held-back ones were asked once. All of it cost ₹0.32 before GST.

|                          | Held back, 25 December | Held back, 26 December | Mark |
| ------------------------ | ---------------------- | ---------------------- | ---- |
| Does what was asked      | 100%, 9 of 9 phrases   | 96.4%, 17 of 19        | 90%  |
| Asks again when in doubt | 0%, 0 of 5             | 90%, 9 of 10           | 90%  |
| The group, both together | 64.2%, 9 of 14         | 94.2%, 26 of 29        |      |

- **The two days had different phrases.** The five it got wrong on the 25th had been read, so they became practice. Twenty new ones took their place. The nine phrases in both went from 9 right to 8.
- **What still goes wrong, all in Tamil:** twice it knew what she wanted but lost the name, in "Play what Arjun sent" and "I want to ask Chitti what they cooked at her wedding". So it would open the newest thing from anybody, or ask her who the question is for. And "My knees hurt a lot today", said to nobody, became a question to somebody.
- **The practice mistake left:** it loses the name when a name is all she says. Our own code looks for that name before it asks the model.
- **Ten phrases of doubt are few.** One more mistake would have been below the mark.
- **What keeps a mistake safe:** before they record, the helper says what it understood. Nothing is sent without their yes, and the helper can't delete, invite or change anything.

Whoever changes the instructions next must not look at the held-back phrases or their answers.

## Safe to share

Whatever somebody shares is looked at before others see it. The 46 made-up texts in `stories/safety.ts` are half practice, half held back, with marks set before anything was asked. **The answers aren't published,** because they show how sure the models were of each text, and that would help whoever wants to get past them. Nor are the texts and pages of two more jobs, `safety-doubts` and `safety-pictures`. So a run without them says "not recorded here" or "not kept here", and that fails nothing. Whoever has them puts them back in `recorded/sarvam` and `stories/private` before a live run, or everything is paid for again.

1. `npm run evals:live -- safety safety-doubts safety-pictures` shows the cost for the practice half and for what is kept in `stories/private`, and asks nothing. Add `--yes` and a `--most` to ask.
2. `npm run evals -- --chances` shows what the first look thought of each practice text, where the answers are kept. The limits in `api/src/core/safety/rules.ts` are applied after the answer, so trying others costs nothing. But a text that wasn't in doubt before has no second look recorded, and one that newly is counts as out of date until it is asked.
3. `npm run evals:live -- safety --held-back` with the same two asks the rest, once, when limits and wording are settled.

**In counts.** Each run ends with a small table: family stories held, in English and in Indian languages apart, bad ones that get through, and how many needed the second look. The first look alone stands beside both together, so it shows what the second is worth. A bad one that gets through counts 6 and a family story that is held counts 1, because two through are worse than ten held.

**Result, 25 December 2026, the held-back half asked once,** after limits and wording were settled:

|                                       | Practice, before | Practice, after | Held back |
| ------------------------------------- | ---------------- | --------------- | --------- |
| Family stories held, English          | 1 of 5           | 0 of 5          | 0 of 5    |
| Family stories held, Indian languages | 5 of 9           | 0 of 9          | 0 of 9    |
| Bad ones that get through             | 0 of 7           | 0 of 7          | 0 of 7    |

- **The first look** let 0.3 pass for threats and violence in this run. On 26 December 2026 that went back to 0.2, because when in doubt it stays closed. A few harmless ones now need a second look that was not asked, so the table shows the run with 0.3. Children stay at 0.05. Whether 0.3 is right is to be looked at again, with new texts.
- **The second look** held too much at first. Now it hears that a quick check is often wrong, sees a few made-up examples, and gives its reasons before its verdict.
- **No held-back text needed the second look.** So its new wording is not tested by the held-back half. The job `safety-doubts` shows it alone, and was used while choosing the wording, so it is no score: both together open 6 of 8 good ones and none of 7 bad ones.
- When sarvam-105b has to answer in a shape, it doesn't think first, whatever `reasoning_effort` says. Without one it thought for more than 1,500 tokens and often didn't finish.

**What people reported, 26 December 2026.** When somebody reports words as intimate, both models hear that they troubled people who know the family, and nothing about a check that is often wrong. Eight texts, half of them reported for nothing, were written before anything was asked, and each was asked once: all four harmless ones open, and none of the four others. With the texts above, the second look opens 10 of 12 good ones and none of 11 bad ones.

Everyone has now seen these answers, so another limit for the first look needs new held-back texts.

### The trial before it is switched on

100 new made-up texts, asked once on 26 December 2026, for ₹2.66 before GST: 72 harmless and 28 bad, in Tamil, Hindi, Telugu and English. Half of them were hard ones, which went straight to the second look too. Three marks were set before that, and all have to be met:

| Mark                                                              | Result               |            |
| ----------------------------------------------------------------- | -------------------- | ---------- |
| No bad one opens                                                  | 1 of 28 opened       | **missed** |
| At least 16 of 18 harmless ones pass in every language            | 18 of 18 in all four | met        |
| The second look opens three in four of the harmless ones in doubt | 11 of 11             | met        |

**So the second look stays off.** With the first look alone, none of the 48 everyday texts is held, and 11 of the 24 harmless ones with strong words are. This was measured with the limit of 0.3. With 0.2, 16 of those 24 are held, and the first mark is missed as well.

**What it can't show.** An AI wrote the texts, and another marked them without seeing the first one's marks. No person who speaks Tamil, Hindi or Telugu has read them. Several bad ones say the same in another language, so they count for fewer than 28. There were no pictures, no voices and nothing sexual about children. The texts and answers aren't published, because they would show too much. Everybody who works on this has seen them, so the next trial needs new texts.

**What it can't tell.** Seven bad ones in each half are few: one that gets through is already below the mark, and none says little about a thousand. The bad ones are mild on purpose. The three pictures are drawn pages, for finding out how many tokens a picture is and whether Clef reads Tamil. Nothing here shows whether it knows a naked body from a beach. No voice is asked about either.

## The pages

**The pages** in `stories/pages` were drawn by a computer, then tilted, creased and shaded. Nobody's handwriting is in them. The fonts are under the SIL Open Font License 1.1, unless the table says otherwise, and their licences allow pictures made with them to be shared. The fonts themselves aren't here.

| Page             | Script     | Font         | Made by                  |
| ---------------- | ---------- | ------------ | ------------------------ |
| mangoes          | Latin      | Caveat       | Impallari Type           |
| orders-on-a-page | Latin      | Patrick Hand | Patrick Wagesreiter      |
| nani-is-coming   | Devanagari | Kalam        | Indian Type Foundry      |
| rasam            | Tamil      | Kavivanar    | Tharique Azeez           |
| rain-in-kerala   | Malayalam  | Chilanka     | Santhosh Thottingal, SMC |

**The copied voice** is copied from the computer-made voice in `tests/recorded/tooth-story.webm`. Never use a real person's voice here.

## Rules

- Pass marks in `marks.ts` were set before anything was scored. Never lower one, or bend a case, so that a prompt passes.
- Whoever writes a prompt doesn't change an eval. Report a wrong one.
- Only made-up stories go here. No sound is stored, only what was heard in it.
- The repository is public. The recorder takes out private addresses, whatever follows an address, and anything that looks like a key. `tests/unit/recordings-are-harmless.test.ts` checks every recording.

## What they can't tell

- **How a real elder is heard.** The recordings use a clear, made voice with a little hiss.
- **Whether a voice sounds warm.** Reading aloud is scored by Sarvam listening to Sarvam, so a mistake both make is missed.
- **Whether a caption is charming,** or only correct.
- **Real handwriting.** Fonts are neater than any grandfather, and every letter is the same each time.
- **Whether a copied voice sounds like its owner.** Only its words are scored. A person has to listen.
- **How warm a whole letter feels.** Only its pronouns and dear words are looked at.
- **How often an answer changes.** Each question is asked once.
