# RPG Battle Card Game — Rules (canonical)

Components, Setup & How To Play

Character Cards

These characters will be your champions in battle. Their **STR** determines how powerful their attacks are, while their **MAG** determines how powerful their healing spells.

To begin setting up the game, take turns drafting each of these characters. For 2-player games, each player should draft 3 characters. For 3-player games, draft 2 each, and for 4 or more players, choose 1 each. Start each character at their maximum HP by placing a marker on that cell on their card. If they would drop below 1 HP during battle, tilt their card sideways to signify that they cannot take action and cannot be healed except via the Revive action.

Character list:

| Name   | HP  | STR | MAG |
| :----: | :-: | :-: | :-: |
| Vex    | 13  | 4   | 4   |
| Kalen  | 17  | 3   | 3   |
| Anya   | 23  | 2   | 2   |
| Sera   | 30  | 1   | 1   |
| Gideon | 17  | 4   | 2   |
| Mystra | 17  | 2   | 4   |
| Sybil  | 23  | 1   | 3   |
| Thorne | 23  | 3   | 1   |

Winning & Losing

When a character would drop below 1 HP, they are considered to have been knocked out, or KO’d. While there is a way to revive them, they cannot be healed with normal healing spells, and if all of a player’s characters are KO’d, they are out of the game. The winner is the last player with at least one character still active.

On Your Turn

For each of your active characters, from left to right, you may have them take one action by playing a card from your hand (other than a Quick Action card, which you may use during other people’s turns). After you have exhausted your actions, you may draw back up to a 5-card hand, or draw 1. This ends your turn and it passes to the next player.

Action Cards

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
- **End of turn.** If you have fewer than 5 cards, draw back up to 5; otherwise draw 1.
- **Empty deck.** The discard pile is shuffled to form a new deck.
- **Elimination.** When all of a player's characters are KO'd, that player is out and their hand is discarded. The last player with a standing character wins.
