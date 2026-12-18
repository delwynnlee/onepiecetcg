import { decks } from './decks.mjs';
import { apply, create, legal, power } from './engine.mjs';

// This deal puts Nami in hand, Jet Pistol in Life and Usopp on top for her reveal.
// Use the stock lists even when the player has edited their lobby decks.
const seed = 23175740;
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
  const [leader, karoo, nami, partner] = you.units;
  const brook = partner?.id === 'ST21-012';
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
        'Hit Kaido at zero Life to win. Your hand is the five cards below. You can swap all five for a new hand once, called a mulligan. Keep these so you can play Karoo for 1 DON!!',
        m => m.type === 'keep');
    case 1:
      if (!karoo) return step(1, 'Play your first Character',
        'You start with 1 active DON!! because you go first. Find the 1 in Karoo’s top left corner. Select him in your hand and choose Play to put him on the field.',
        play('ST01-003'));
      return step(1, 'Pass the turn',
        'Your DON!! is now rested (spent). It stays with you and becomes active again next turn. Neither player can attack on their first turn. End yours now.', end);
    case 3:
      if (you.units.length === 2) return step(2, 'Set up a Blocker',
        'You refreshed your spent DON!!, drew a card and gained 2 more DON!! Play Chopper for 1. As a Blocker, he can take an attack meant for someone else.',
        play('ST01-006'));
      if (!karoo.don) return step(2, 'Power up Karoo',
        'Karoo needs 5,000 power to hit Kaido. Select Karoo on the field and give him 1 active DON!! for +1,000 power this turn.',
        m => m.type === 'attach' && m.to === 1);
      if (!you.used) return step(2, 'Use your Leader’s effect',
        'Once per turn, Luffy can reuse a spent DON!! Select your Leader and give Karoo the rested DON!! you spent on Chopper. Keep your active one for defense.',
        m => m.type === 'leader' && m.to === 1);
      if (!karoo.rested) return step(2, 'Attack with Karoo',
        'Select Karoo and attack Kaido, the opposing Leader. It’s 5,000 against 5,000. The attacker wins ties. Attacking rests Karoo, so he can’t attack again right now.', m => hit(m) && m.from === 1);
      if (!leader.rested) return step(2, 'Attack with your Leader',
        'Kaido took a Life card into hand. Karoo is rested. On a table you’d turn him sideways. Here his card dims. Luffy is still active, so select him and attack Kaido again.', hit);
      return step(2, 'Save a DON!!',
        'Kaido has 3 Life left. End your turn with 1 DON!! active. You’ll use it to play a Counter Event, a one-time card that helps you defend.', end);
    case 4:
      if (g.phase === 'block') return step(3, 'Block the attack',
        'Sheepshead can attack Karoo because he’s rested. His DON!! bonus ended with your turn. Select Chopper to block. He’ll rest and become the new target.',
        m => m.type === 'block');
      if (g.battle.to !== 0) return step(3, 'Let the block resolve',
        'Chopper’s 1,000 loses to 5,000. Resolve the battle to let him get knocked out (K.O.). That sends him to the trash, your discard pile. Save your Counter for Luffy.', pass);
      if (!g.battle.counter) return step(3, 'Counter from hand',
        'Kaido attacks Luffy for 7,000. A Counter adds power for this battle. Select Guard Point in hand and pay 1 DON!! for +3,000. A Character’s printed Counter would be free.',
        m => m.type === 'counter' && you.hand[m.hand] === 'ST01-014');
      return step(3, 'Win on defense',
        'Luffy’s 8,000 beats Kaido’s 7,000. Resolve the battle to protect your Life. This Counter bonus ends with the battle.', pass);
    case 5:
      if (!nami) return step(4, 'Set up an attack effect',
        'Play Nami for 2 DON!! Look at her blue When Attacking label. She has to wait a turn to attack, but her effect can double her power when she does.', play('OP04-011'));
      if (!partner) return step(4, 'Choose your plan',
        'Spend your last 3 DON!! on Zoro or Brook. Zoro has Rush, so he can attack right away. Brook waits a turn, then his attack can give spent DON!! to a teammate.',
        m => play('OP01-025')(m) || play('ST21-012')(m));
      if (!leader.rested || (!brook && !partner.rested)) return step(4, brook ? 'Cover for your crew' : 'Try Rush',
        brook ? 'Nami and Brook just joined. They’ll be ready to fight next turn. Attack Kaido with Luffy now.'
          : 'Attack Kaido with Luffy and Zoro in either order. Rush lets Zoro fight before Nami can. Each hit takes one Life.',
        hit, 'Select an active card with at least 5,000 power, then choose Attack.');
      return step(4, 'Prepare for a hit',
        'You spent all your DON!! End the turn. This time, you’ll see what happens when you take damage.', end);
    case 6:
      if (g.phase === 'counter') return step(5, 'Take a hit',
        'Kaido attacks your Leader. Resolve without a Counter to take 1 damage. Look for a Trigger, a special effect you can use when taking a Life card.', pass);
      return step(5, 'Choose a Life Trigger',
        'Your Life dropped to 4. Use Jet Pistol’s Trigger to knock out Sheepshead for free, or take the card into hand for later.',
        m => m.type === 'take' || (m.type === 'trigger' && m.to === 1));
    case 7:
      if (g.phase === 'over') return step(6, 'You won the match!',
        'You landed the final hit at zero Life. Try a full match against the AI. Look for the lightning bolt on cards with attack effects.', () => false);
      if (!nami.rested) return step(6, 'Take a chance with Nami',
        'Attack Kaido with Nami. She starts at 3,000 against 5,000, but When Attacking reveals your top card before the battle. A Character with 6,000 or more gives her +3,000.',
        m => m.type === 'attack' && m.from === 2 && m.to === 0);
      if (brook) {
        if (you.units.length === 4) return step(6, 'Set up Brook’s combo',
          'Nami hit for 6,000! Brook can give away 2 rested DON!! when he attacks. Play Sentomaru for 2 to put those DON!! to work twice.', play('ST21-007'));
        if (!partner.don) return step(6, 'Boost Brook',
          'Brook needs another 1,000 to match Kaido. Give Brook 1 active DON!! Leave the 2 rested ones for his effect.',
          m => m.type === 'attach' && m.to === 3);
        if (!partner.rested) return step(6, 'Start the combo',
          'Attack Kaido with Brook. His effect lets you choose who gets the rested DON!! before Kaido can block or counter.',
          m => hit(m) && m.from === 3);
        if (g.phase === 'onAttack') return step(6, 'Pass the power to Karoo',
          'Give both rested DON!! to Karoo. Brook will still attack for 5,000 and Karoo will be ready to attack for 5,000 next.',
          m => m.type === 'effect' && m.to === 1 && m.count === 2);
      }
      return step(6, 'Land the final hit',
        (brook ? 'Brook took the last Life card and powered up Karoo.' : 'Nami’s 6,000 beat Kaido’s 5,000 and took his last Life card.') +
        ' Zero Life isn’t defeat yet. Choose an attacker to land one more hit.', hit,
        'Look for an active attacker with at least 5,000 power. Luffy wins a tie.');
  }
}

// Replaying the short path makes undo include the opponent's entire reply.
// Keep full move indices for the Arena log and only human choices for progress.
export function tutorial(cards, choices = []) {
  const game = create(pair, cards, seed);
  const record = { pair, seed, actions: [] };
  const path = [];
  let lastEffect = null;
  for (;;) {
    const options = legal(game, cards);
    let move;
    if (game.actor === 0 || game.phase === 'over') {
      const guide = lesson(game, cards, options);
      const index = choices[path.length];
      if (!Number.isInteger(index) || !guide.moves[index]) return { game, record, path, guide, lastEffect };
      move = guide.moves[index];
      path.push(index);
    } else {
      move = opponent(game, options);
    }
    record.actions.push(options.indexOf(move));
    const human = game.actor === 0;
    apply(game, cards, move);
    if (human) lastEffect = game.attackEffect;
  }
}
