<h1><a href="https://anvaya.dabll.ing"><img src="docs/images/home.jpg" alt="Anvaya. Unconditional love. One interaction away. A family of shadow puppets laughs under a big moon." width="100%"></a></h1>

<p align="center">
  <img src="docs/images/label-tests.svg" alt="Tests: over 2,000" height="28">
  <img src="docs/images/label-versions.svg" alt="Versions of the story: at least 4" height="28">
</p>

<p align="center">🪔 <b><a href="https://anvaya.dabll.ing">It's live: anvaya.dabll.ing</a></b><br>🎬 <b><a href="https://anvaya.dabll.ing/#film">Watch the film</a></b>. Two minutes. Bring a laddoo.</p>

**Unconditional love. One interaction away.** You ask somebody you love for a story. They tap one big button and talk: no account, no password. You hear it in their own voice, and with their yes to AI you read it in your language too.

**It's nearly the new year. Call home.** Have the cake. Let someone tell you that story for the ninth time, and this time, listen to the end.

🎬 Appa has a story. He's told it nine times.<br>
🙄 Aai was there. That isn't what happened.<br>
🧓 Nonna knows what really happened. Nobody has asked her.<br>
📞 You could ask her. There's a phone in your hand.

<details>
<summary><b>🎁 Do not open until the new year</b></summary>
<br>

You opened it. Of course you did. There's a first time for everything.

- 🎒 The first day of school, and who cried more.
- 🥊 The first fist fight. You should have seen the other fellow.
- 🟠 The first lie. It was about the laddoo.
- 💌 The first letter that never got posted.
- 🚲 The first bicycle, and the first wall.
- 🦷 The first tooth to fall out, and where it was buried.

You don't remember half of them. **Somebody does.**

That's the recipe: a little sweet, a little sour, far too much chilli, stirred for years by people who love you. It gets better every time it's told, and slightly less true.

So go and ask. Ask your grandparents. Ask the uncle who gets it wrong and the aunt who corrects him. If nobody picks up, try the tooth fairy. She keeps records.

</details>

## Try it in three minutes

You play both parts: Arjun, who asks, and Appa, his dad, who has been waiting for somebody to ask. You need a microphone, and Chrome or Safari. Please use made-up names and stories.

1. **Be Arjun.** [Open an account](https://anvaya.dabll.ing/sign-up), and start a circle. A circle is a family. Call it Raman family.
2. **Add Appa.** Tap **Ask**. His name is Raman, and you call him Appa. Choose the language that you'll speak as him, such as Tamil or Hindi. That's where the fun is.
3. **Ask.** Tap **Write it**: "What did you do when my first tooth fell out?" Send it, then share the link and copy it.
4. **Be Appa.** Open the link in a new tab. Tap the big button to see the question. Tap it again, allow the microphone, and talk for ten seconds. Clear your throat first, he always does. Tap once more to stop. Say yes to AI, and send it.
5. **Be Arjun again.** Back in the first tab, tap **Back home**, then **Listen now**. Every recording is checked before anybody hears it, and the words can take a few minutes. Appa has kept you waiting longer than that.

A link works once. For a second go, add an uncle.

## The cast

<p align="center">
  <img src="docs/images/cast-node.svg" alt="Node, the engine room" width="150">
  <img src="docs/images/cast-typescript.svg" alt="TypeScript, the strict aunt" width="150">
  <img src="docs/images/cast-hono.svg" alt="Hono, the messenger" width="150">
  <img src="docs/images/cast-cloudflare.svg" alt="Cloudflare, lives everywhere" width="150">
  <img src="docs/images/cast-postgres.svg" alt="Postgres, remembers it all" width="150">
  <img src="docs/images/cast-react.svg" alt="React, still in make-up" width="150">
  <img src="docs/images/cast-vite.svg" alt="Vite, talks very fast" width="150">
  <img src="docs/images/cast-vitest.svg" alt="Vitest, the critic" width="150">
  <img src="docs/images/cast-actions.svg" alt="GitHub Actions, the night watch" width="150">
  <img src="docs/images/cast-secret.svg" alt="Name withheld. You'll see" width="150">
</p>

React's portrait was painted before the premiere. She's out of make-up now.

## What Sarvam does

Anvaya is powered by [Sarvam AI](https://www.sarvam.ai), which understands Appa. We're still working on the rest of the family.

| In the family                                                     | With Sarvam                                           |
| ----------------------------------------------------------------- | ----------------------------------------------------- |
| Writes down what Appa says, in his own language                   | Saaras v4                                             |
| Tells you what he said, in yours                                  | Sarvam-105B                                           |
| Puts a letter into your language                                  | Sarvam Translate                                      |
| Reads a question or a reply aloud                                 | Bulbul v4 Flash                                       |
| Tells the old tales in Grandma's voice, once she has lent it      | Voice cloning                                         |
| Checks words and pictures before others see them                  | Prism and Clef                                        |
| Turns a story into a puppet show, and helps when you ask by voice | Sarvam-105B                                           |
| Reads Grandpa's handwriting                                       | Document AI: built, but switched off on the live site |

The recording always stays the original. AI only ever adds to it.

**Still cooking:** the puppet shows are an early version, the app itself speaks only English and Tamil so far, and Grandpa's handwriting is still winning.

**The long story:** [Five things AI taught us about family](https://nishthara.hashnode.dev/five-things-ai-taught-us-about-family). It leads to the others.

## Behind the scenes

You'll need [Node](https://nodejs.org) 22 or newer. No keys and no accounts: it uses made-up answers unless `AI` in `api/.dev.vars` says otherwise.

```sh
git clone https://github.com/nishthara/anvaya.git
cd anvaya
npm install
npm test
```

To see it, open two terminals:

```sh
npm run dev:api              # the backend, with its database in .data
npm run dev -w web-lamp      # the app: http://localhost:5173/sign-up
```

Invitations and password resets are printed in the first one. Delete `.data` to start again. The tests are having a lovely time. [The rest is in docs](docs/README.md).

---

Entered in the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon), **Call Family More** track. [Privacy](PRIVACY.md) · [Copyright and logos](NOTICE.md)
