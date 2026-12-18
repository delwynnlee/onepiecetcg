import { decks } from './decks.mjs';
import { apply, create, legal, power } from './engine.mjs';

// This deal puts the four lesson cards in hand and Jet Pistol on top of Life.
// Use the stock lists even when the player has edited their lobby decks.
const seed = 332756;
const pair = ['straw-hat-rush', 'onigashima'].map(id => decks.find(d => d.id === id));

function opponent(g, options) {
  const p = g.players[1];
  const pick = (type, match = () => true) => options.find(m => m.type === type && match(m));
  if (g.phase === 'mulligan') return pick('keep');
  if (g.phase === 'trigger') return pick('take');
  if (g.phase !== 'main') return pick('pass');

  if (g.turn === 2 && p.units.length === 1) return pick('play', m => p.hand[m.hand] === 'ST04-007');
  if (g.turn === 4) {
    // Threaten the rested Character first, then the Leader.
    const [leader, crew] = p.units;
    if (!crew.don) return pick('attach', m => m.to === 1);
    if (!crew.rested) return pick('attack', m => m.from === 1 && m.to === 1);
    if (leader.don < 2) return pick('attach', m => m.to === 0);
  }
  if (g.turn >= 4 && !p.units[0].rested) return pick('attack', m => m.from === 0 && m.to === 0);
  return pick('end');
}

function lesson(g, cards, options) {
  const [you, rival] = g.players;
  const [leader, karoo] = you.units;
  const step = (chapter, title, text, allowed, hint) => ({
    chapter, title, text, hint, moves: options.filter(allowed),
  });
  const play = id => m => m.type === 'play' && you.hand[m.hand] === id;
  const end = m => m.type === 'end';
  const pass = m => m.type === 'pass';
  const hit = m => m.type === 'attack' && m.to === 0 && power(g, cards, 0, m.from) >= power(g, cards, 1, 0);

  switch (g.turn) {
    case 0:
      return step(1, 'Your first hand',
        'You can redraw all five cards once. For this match, keep Karoo and the rest of your hand. Your goal is to hit Kaido at zero Life.',
        m => m.type === 'keep');
    case 1:
      if (!karoo) return step(1, 'Play your first Character',
        'DON!! pays for cards. You go first with 1 active DON!! to spend. Select Karoo in your hand and choose Play.',
        play('ST01-003'));
      return step(1, 'Pass the turn',
        'Karoo is on the field. Paying his cost rested your DON!! until your next turn. Neither player can attack on their first turn.', end);
    case 3:
      if (you.units.length === 2) return step(2, 'Set up a Blocker',
        'Your opponent played Sheepshead. You drew a card, refreshed your DON!! and gained two more. Play Chopper for 1 to block later.',
        play('ST01-006'));
      if (!karoo.don) return step(2, 'Power up Karoo',
        'Karoo needs 5,000 power to hit Kaido. Select Karoo on the field and give him 1 active DON!! for +1,000 power this turn.',
        m => m.type === 'attach' && m.to === 1);
      if (!you.used) return step(2, 'Use your Leader’s effect',
        'Karoo has 4,000 power. Select your Leader, Luffy, to give Karoo the rested DON!! you spent on Chopper. This saves 1 active DON!! for defense.',
        m => m.type === 'leader' && m.to === 1);
      if (!karoo.rested) return step(2, 'Attack with Karoo',
        'It’s 5,000 against 5,000. The attacker wins a tie. Select Karoo and attack Kaido, the opposing Leader.', m => hit(m) && m.from === 1);
      if (!leader.rested) return step(2, 'Attack with your Leader',
        'Kaido took a Life card into hand. Karoo is now rested, but Luffy is still active. Select Luffy and attack Kaido again.', hit);
      return step(2, 'Save a DON!!',
        'Two hits brought Kaido down to 3 Life. End your turn with 1 DON!! still active so you can pay for a Counter Event.', end);
    case 4:
      if (g.phase === 'block') return step(3, 'Block the attack',
        'Karoo is rested, so Sheepshead can target him. His DON!! bonus only lasts for your turn. Select Chopper to block.',
        m => m.type === 'block');
      if (g.battle.to !== 0) return step(3, 'Let the block resolve',
        'Chopper took Karoo’s place. At 1,000 against 5,000 he’ll be knocked out. Resolve the battle and save your Counter for Luffy.', pass);
      if (!g.battle.counter) return step(3, 'Counter from hand',
        'Karoo is safe. Kaido now attacks Luffy with 7,000 power. Select Guard Point in hand and spend your last active DON!! to add 3,000.',
        m => m.type === 'counter' && you.hand[m.hand] === 'ST01-014');
      return step(3, 'Win on defense',
        'Luffy’s 8,000 beats Kaido’s 7,000. Resolve the battle to protect your Life. This Counter bonus ends with the battle.', pass);
    case 5:
      if (you.units.length === 2) return step(4, 'Bring in a Rush attacker',
        'You kept all 5 Life. Play the 3-cost Zoro from your hand. Rush lets him attack on the turn he enters play.', play('OP01-025'));
      if (!rival.life.length) return step(4, 'One hit away',
        'Kaido has zero Life and all three of your attackers are rested. End your turn. You’ll need one more hit to win.', end);
      return step(4, `Deal ${rival.life.length} more damage`,
        'Get Kaido to zero Life this turn. Choose the order of your attacks. Each attacker needs at least 5,000 power.',
        m => hit(m) || (karoo.don < 2 && m.to === 1 && (m.type === 'attach' || m.type === 'leader')),
        karoo.don < 2 ? `Give Karoo ${2 - karoo.don} more DON!! to reach 5,000. Luffy and Zoro already have enough power.`
          : 'Select each active attacker and attack Kaido. Rested cards have already attacked.');
    case 6:
      if (g.phase === 'counter') return step(5, 'Take a hit',
        'Kaido attacks your Leader. Resolve without a Counter to take 1 damage and check your top Life card for a Trigger.', pass);
      return step(5, 'Choose a Life Trigger',
        'Your Life dropped to 4. Use Jet Pistol’s Trigger to knock out Sheepshead for free, or take the card into hand for later.',
        m => m.type === 'take' || (m.type === 'trigger' && m.to === 1));
    case 7:
      if (g.phase === 'over') return step(6, 'You won the match!',
        'You landed the final hit at zero Life. Try a full match against the AI with a fresh hand and choose your own strategy.', () => false);
      const outcome = rival.units.length === 1 ? 'Jet Pistol cleared Sheepshead.' : 'Jet Pistol is in your hand.';
      return step(6, 'Land the final hit',
        `${outcome} Kaido has zero Life. Choose an active attacker strong enough to win the battle.`, hit,
        'Luffy and Zoro each have 5,000 power. Either can win a tie against Kaido.');
  }
}

// Replaying the short path makes undo include the opponent's entire reply.
// Keep full move indices for the Arena log and only human choices for progress.
export function tutorial(cards, choices = []) {
  const game = create(pair, cards, seed);
  const record = { pair, seed, actions: [] };
  const path = [];
  for (;;) {
    const options = legal(game, cards);
    let move;
    if (game.actor === 0 || game.phase === 'over') {
      const guide = lesson(game, cards, options);
      const index = choices[path.length];
      if (!Number.isInteger(index) || !guide.moves[index]) return { game, record, path, guide };
      move = guide.moves[index];
      path.push(index);
    } else {
      move = opponent(game, options);
    }
    record.actions.push(options.indexOf(move));
    apply(game, cards, move);
  }
}
