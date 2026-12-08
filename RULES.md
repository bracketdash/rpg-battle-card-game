# RPG Battle Card Game — Rules (canonical)

## Components, Setup & How To Play

### Character Cards

These characters will be your champions in battle. Their **STR** determines how powerful their attacks are, while their **MAG** determines how powerful their healing spells. Each also has a signature **ability**.

To begin setting up the game, take turns drafting each of these characters. For 2-player games, each player should draft 3 characters. For 3- and 4-player games, draft 2 each. In 3- and 4-player games every champion starts with **+3 HP**. Start each character at their maximum HP by placing a marker on that cell on their card. If they would drop below 1 HP during battle, tilt their card sideways to signify that they cannot take action and cannot be healed except via the Revive action.

| Name   | HP  | STR | MAG | Ability |
| :----: | :-: | :-: | :-: | :------ |
| Vex    | 14  | 4   | 4   | **Riposte.** When Vex dodges an attack, the attacker takes 2 damage. |
| Kalen  | 17  | 3   | 3   | **Spellblade.** When Kalen's attack lands, he restores 3 HP (once per card). |
| Anya   | 23  | 3   | 2   | **True Aim.** Anya's attacks can't be dodged or countered. |
| Sera   | 30  | 2   | 1   | **Guardian.** While Sera stands, enemies' single-target attacks must target her. In 2-player games, each hit on her deals 2 less (min 1). |
| Gideon | 18  | 4   | 2   | **Warlord.** When Gideon knocks out a character, draw 1 card. |
| Mystra | 18  | 2   | 4   | **Wellspring.** Mystra's heals and revives restore 3 extra HP. |
| Sybil  | 21  | 1   | 3   | **Foresight.** While Sybil stands, you draw up to 6 cards at the end of your turn instead of 5. |
| Thorne | 25  | 3   | 1   | **Berserk.** At half HP or less, Thorne has +2 STR. |

### Winning & Losing

When a character would drop below 1 HP, they are considered to have been knocked out, or KO’d. While there is a way to revive them, they cannot be healed with normal healing spells, and if all of a player’s characters are KO’d, they are out of the game. The winner is the last player with at least one character still active.

### On Your Turn

For each of your active characters, from left to right, you may have them take one action by playing a card from your hand (other than a Quick Action card, which you may use during other people’s turns). After you have exhausted your actions, you may draw back up to a 5-card hand, or draw 1. This ends your turn and it passes to the next player.

**Free action: Trade.** At any time during your turn, you may discard 2 cards from your hand to draw 1 from the deck. This doesn't count as one of your characters' actions, and you may do it more than once a turn. It helps when you're stuck with a hand you can't use.

### Action Cards

These 100 cards comprise the possible actions your characters may take during battle. Once all players have completed their character draft, shuffle these and deal 5 cards to each player, then place the rest of the cards facedown as the draw deck, with space next to it for a discard pile.

| Name          | Qty | Description                                         |
| :-----------: | :-: | :-------------------------------------------------: |
| Attack        | 13  | Deal STR damage to one character.                   |
| Attack II     | 10  | Deal STR X 2 damage to one character.               |
| Attack III    | 8   | Deal STR X 3 damage to one character.               |
| Attack All    | 9   | Deal STR damage to all opposing characters.         |
| Attack All II | 3   | Deal STR X 2 damage to all opposing characters.     |
| Heal          | 5   | Remove MAG damage from one character.               |
| Heal II       | 3   | Remove MAG X 2 damage from one character.           |
| Heal III      | 2   | Remove MAG X 3 damage from one character.           |
| Heal All      | 2   | Remove MAG damage from all friendly characters.     |
| Heal All II   | 1   | Remove MAG X 2 damage from all friendly characters. |
| Absorb        | 4   | Move up to MAG damage from elsewhere to self.       |
| Absorb II     | 3   | Move up to MAG X 2 damage from elsewhere to self.   |
| Absorb III    | 2   | Move up to MAG X 3 damage from elsewhere to self.   |
| Revive        | 7   | Revive and heal a character up to MAG HP.           |
| Revive II     | 3   | Revive and heal a character up to MAG X 2 HP.       |
| Discard       | 4   | An opponent must discard 1 card from their hand.    |
| Discard II    | 2   | An opponent must discard 2 cards from their hand.   |
| Draw          | 4   | You may draw an additional card.                    |
| Draw II       | 2   | You may draw up to 2 additional cards.              |
| Steal         | 3   | Take a card, sight unseen, from an opponents hand.  |
| Dodge         | 7   | Use when being attacked to take zero damage.        |
| Counter       | 3   | Use when being attacked to reverse the attack.      |


---

## Balance notes (v2)

The original character list (HP/STR/MAG only) was tuned with thousands of simulated games (`npm run balance`, random drafts, CPU players). Findings and changes:

- **Sera was far too weak** (her team won 35% of 2-player games): STR 1 / MAG 1 made her turns nearly worthless, and high HP alone doesn't stop opponents from attacking her allies. She now has STR 2 and **Guardian**. The armor part of Guardian only applies in 2-player games: in free-for-all, toughness is worth much more (she won ~60% with armor there).
- **Gideon and Vex were the strongest picks** (~58%). Instead of nerfs, everyone else was brought up, and both got +1 HP because they are the first to fall in 3–4 player games.
- **Anya** (STR 2 → 3, True Aim), **Mystra** (+1 HP, Wellspring), **Sybil** (−2 HP, Foresight), **Thorne** (+2 HP, Berserk) and **Kalen** (Spellblade) were adjusted so every champion now wins **48–52%** of the 2-player games they're in.
- **4-player games draft 2 champions each** (all eight are used). With 1 each, a single glass-cannon pick was eliminated almost instantly (Vex won 7% of 4-player games).
- **+3 HP in 3–4 player games**: each champion faces more attackers in a free-for-all, which punished low-HP champions.

## Digital edition: clarifications

These rules are canonical and drive `js/engine.js`. Where the table-top text leaves room for interpretation, the digital edition does this:

- **Draft order.** Players alternate picks (P1, P2, P1, …). Whoever made the **last pick takes the first turn**, to offset the first-pick advantage.
- **Acting order.** Your standing characters act left to right, once each. A character revived mid-turn who sits to the *right* of the one acting still gets their action that turn.
- **Skipping.** Any character may skip their action.
- **Targets.** Attacks target opposing characters. Heal targets an injured, standing ally. Revive targets one of your own KO'd characters and sets their HP to MAG × n (capped at max HP).
- **Absorb** moves damage *from your other standing characters* onto the acting character (healing them). You choose how much from each ally, up to the cap. Absorbing can knock out the absorber.
- **Discard** removes random cards from the opponent's hand. **Steal** takes a random card. With more than two players you choose which opponent.
- **Quick actions.** Dodge and Counter can't be played on your own turn. When one of your characters is targeted by an attack and you hold one, you're asked whether to use it. *Attack All* asks separately for each character it hits.
  - *Dodge*: that character takes no damage.
  - *Counter*: the attacker takes the damage instead. A counter can't be dodged or countered.
- **Trade.** Pick any 2 cards (Dodge and Counter included), then draw 1. You can trade before, between or after your characters' actions, as often as you hold 2 cards, but not while an attack is waiting for someone's reaction. The new card is drawn before the 2 traded cards go on the discard pile, so a reshuffle can't hand them straight back. CPU players trade when their acting character has nothing to play, giving up their two least useful cards (never a Dodge or Counter); Easy CPUs don't trade.
- **End of turn.** If you have fewer than 5 cards, draw back up to 5; otherwise draw 1.
- **Empty deck.** The discard pile is shuffled to form a new deck.
- **Elimination.** When all of a player's characters are KO'd, that player is out and their hand is discarded. The last player with a standing character wins.
