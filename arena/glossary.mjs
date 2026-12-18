export function glossary() {
  return `
    <details open>
      <summary><strong>DON!! · Active · Rested · Attached</strong></summary>
      <p><b>DON!!</b> is your energy. On each of your turns, take 2 from your separate deck of 10, or as many as remain. The player who goes first takes just 1 on their first turn.</p>
      <p><b>Active</b> means upright and ready. To pay a cost of 2, turn 2 active DON!! sideways.</p>
      <p><b>Rested</b> means sideways and used. Spent DON!! stays on the table. Attacking also rests the attacker.</p>
      <p><b>Attached</b> means tucked under a Leader or Character. Give it 1 active DON!! for +1,000 power during your turn. You can’t spend that DON!! too.</p>
      <p><b>Refresh</b> starts your turn. Get your attached DON!! back and turn your rested cards upright.</p>
    </details>
    <details>
      <summary><strong>Leader · Life · Trigger</strong></summary>
      <p>Your <b>Leader</b> stays on the field. Its Life number tells you how many cards to set aside face down.</p>
      <p>When your Leader takes damage, take a <b>Life</b> card into your hand. If it has a <b>Trigger</b>, you may reveal it and use that effect instead.</p>
      <p>Taking damage at zero Life loses the game. Running out of cards in your main deck also loses the game.</p>
    </details>
    <details>
      <summary><strong>Hand · Mulligan · Field · Trash</strong></summary>
      <p>Your <b>hand</b> holds cards only you can see. A <b>mulligan</b> lets you shuffle your opening five back into the deck and draw five new cards once.</p>
      <p>The <b>field</b> is the table where cards are in play. The <b>trash</b> is your face-up discard pile.</p>
    </details>
    <details>
      <summary><strong>Play · Character · Event · Stage</strong></summary>
      <p>To <b>play</b> a card from hand, pay the cost at the top left.</p>
      <p>A <b>Character</b> joins your crew and can fight. You have room for five.</p>
      <p>An <b>Event</b> has a one-time effect and goes to the trash. A <b>Stage</b> stays to support you. You have room for one.</p>
    </details>
    <details>
      <summary><strong>Attack · Rush · Power · K.O.</strong></summary>
      <p>Rest an active Leader or Character to attack the opposing Leader or a rested Character. Neither player can attack on their first turn.</p>
      <p>A new Character usually waits until your next turn to attack. <b>Rush</b> lets it attack the turn you play it.</p>
      <p>Compare <b>power</b> at the top right, including bonuses. The attacker wins ties. A hit damages a Leader or knocks out a Character. A <b>K.O.</b> sends that Character to the trash.</p>
    </details>
    <details>
      <summary><strong>Blocker · Counter · Counter Event</strong></summary>
      <p>Rest an active <b>Blocker</b> to make it the target of the attack.</p>
      <p>Then you can discard a Character from hand to add its <b>Counter</b> value (left edge) to the defender for this battle. This costs no DON!!</p>
      <p>A <b>Counter Event</b> costs DON!! to use. Combine Counters to beat the attack. Against 5,000 power, you need more than 5,000 to stay safe.</p>
    </details>
    <details>
      <summary><strong>Card effects · When Attacking · DON!! ×1</strong></summary>
      <p><b>On Play</b> happens when a card enters play. <b>When Attacking</b> happens as you declare the attack, before anyone blocks. You don’t need to hit.</p>
      <p><b>DON!! ×1</b> requires at least one attached DON!! for that effect. <b>DON!! −1</b> means return one DON!! from the field to your DON!! deck.</p>
      <p><b>Activate Main</b> means you choose when to use the effect during your main phase, between other actions. <b>Once Per Turn</b> limits that effect to one use each turn.</p>
    </details>`;
}
