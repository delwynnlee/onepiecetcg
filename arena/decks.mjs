import { fleets } from './fleets.mjs';
import { implemented } from './abilities.mjs';

// Arena practice lists. Each pair is [copies, card number], excluding the Leader and DON!!
export const decks = [
  {
    id: 'straw-hat-rush', name: 'Straw Hat Rush', style: 'Aggro', leader: 'ST01-001',
    blurb: 'Send in Rush attackers, then let Brook give spent DON!! to your next attacker.',
    cards: [
      [3, 'ST01-003'], [4, 'ST01-006'], [4, 'ST01-014'], [3, 'ST01-004'],
      [4, 'OP04-011'], [4, 'ST21-012'],
      [1, 'ST21-005'], [3, 'ST21-007'], [2, 'ST01-017'], [1, 'ST01-008'],
      [2, 'ST01-013'], [4, 'OP01-025'], [3, 'ST01-010'], [3, 'ST01-015'],
      [1, 'OP10-013'], [3, 'OP11-003'], [4, 'ST01-012'], [1, 'P-016'],
    ],
  },
  {
    id: 'second-wind', name: 'Second Wind', style: 'Midrange', leader: 'ST02-001',
    blurb: 'Rest a Blocker with Zoro, draw with Raizo and save three DON!! for Kid’s second attack.',
    cards: [
      [3, 'ST02-012'], [4, 'ST02-004'], [4, 'ST02-008'], [2, 'ST02-011'],
      [4, 'OP01-052'], [4, 'ST12-008'],
      [4, 'ST02-016'], [2, 'OP01-053'], [2, 'OP01-037'], [1, 'ST02-002'],
      [4, 'ST02-005'], [2, 'OP02-038'], [1, 'ST02-006'], [1, 'OP01-045'],
      [3, 'OP12-023'], [2, 'OP02-039'], [3, 'OP07-028'], [4, 'ST02-013'],
    ],
  },
  {
    id: 'desert-storm', name: 'Desert Storm', style: 'Tempo', leader: 'ST03-001',
    blurb: 'Attack with Weevil to return a Character to hand. Refill your own hand with Haruta.',
    cards: [
      [4, 'OP13-045'], [4, 'OP08-042'],
      [4, 'ST03-008'], [1, 'ST03-011'], [4, 'ST03-006'], [2, 'OP01-082'],
      [4, 'ST03-017'], [1, 'ST03-002'], [4, 'ST03-013'], [1, 'ST03-012'],
      [2, 'OP02-054'], [4, 'ST03-015'], [3, 'ST38-002'], [3, 'OP09-055'],
      [2, 'OP12-049'], [2, 'OP12-050'], [2, 'OP02-055'], [3, 'ST03-009'],
    ],
  },
  {
    id: 'onigashima', name: 'Onigashima', style: 'Ramp', leader: 'ST04-001',
    blurb: 'Gain DON!! with Zoro-Juurou and Onigashima Island. At eight DON!!, San-Gorou draws on attack.',
    cards: [
      [3, 'ST04-009'], [4, 'ST04-016'], [3, 'ST04-007'], [4, 'ST04-011'],
      [4, 'OP05-067'], [4, 'ST18-003'],
      [3, 'OP01-100'], [2, 'OP01-104'], [1, 'ST04-013'], [4, 'ST04-017'],
      [1, 'ST04-012'], [3, 'ST04-014'], [1, 'OP01-107'], [1, 'OP12-076'],
      [4, 'ST04-015'], [3, 'OP17-070'], [3, 'OP01-092'], [2, 'OP18-062'],
    ],
  },
  {
    id: 'knockout', name: 'Knockout', style: 'Control', leader: 'ST08-001',
    blurb: 'Attack with Sengoku or Tashigi to lower costs, then K.O. bigger targets with Gum-Gum Pistol.',
    cards: [
      [3, 'ST06-003'], [3, 'ST08-003'], [3, 'ST06-007'], [4, 'ST06-014'],
      [4, 'OP02-105'], [4, 'ST06-005'],
      [2, 'OP02-104'], [3, 'ST08-007'], [1, 'ST06-013'], [4, 'ST08-015'],
      [4, 'OP04-089'], [3, 'ST08-012'], [3, 'ST06-011'], [1, 'ST08-010'],
      [2, 'OP15-089'], [2, 'ST14-013'], [2, 'OP11-093'], [2, 'OP12-082'],
    ],
  },
  {
    id: 'last-stand', name: 'Last Stand', style: 'Defense', leader: 'ST09-001',
    blurb: 'Rest defenders with Usopp. At one Life or less, Fuza can knock out a Character while attacking.',
    cards: [
      [3, 'OP03-101'], [4, 'ST09-006'], [3, 'OP03-107'], [2, 'OP04-113'],
      [4, 'ST29-002'], [4, 'OP07-106'],
      [4, 'ST07-007'], [1, 'ST09-011'], [3, 'ST09-009'], [2, 'OP17-107'],
      [3, 'OP14-106'], [1, 'ST09-003'], [4, 'ST09-004'], [3, 'ST09-013'],
      [2, 'ST29-010'], [2, 'OP12-106'], [3, 'OP18-111'], [2, 'OP14-101'],
    ],
  },
  ...fleets,
];

const leaders = new Set(decks.map(deck => deck.leader));
// Catalog imports can introduce new card text. Only exact simple templates
// are automatically supported. Everything else requires an explicit rule.
const simpleBlock = '[Blocker] (After your opponent declares an attack, you may rest this card to make it the new target of the attack.)';
const simpleRush = '[Rush] (This card can attack on the turn in which it is played.)';
const stockIds = new Set(decks.slice(0,6).flatMap(deck => deck.cards.map(([, id]) => id)));
function playable(c) {
  if (!['C', 'E', 'S'].includes(c.k)) return false;
  if (stockIds.has(c.id) || implemented.has(c.id)) return true;
  return c.k === 'C' && Number.isInteger(c.pow) && Number.isInteger(c.cost) &&
    (!c.fx || c.fx === simpleBlock || c.fx === simpleRush) && (!c.tr || c.tr === '[Trigger] Play this card.');
}

const catalogs = new WeakMap();
export function poolFor(leader, cards) {
  if (!leaders.has(leader) || cards[leader]?.k !== 'L') return [];
  if (!catalogs.has(cards)) catalogs.set(cards, new Map());
  const cache = catalogs.get(cards);
  if (!cache.has(leader)) {
    const ids = Object.values(cards).filter(c => cards[leader].col.includes(c.col) && playable(c) &&
      (c.id !== 'ST04-017' || cards[leader].ty.includes('Animal Kingdom Pirates')))
      .map(c => c.id);
    cache.set(leader, ids);
  }
  return cache.get(leader).slice();
}

// Apply the same restrictions to built-in lists and user edits. Count by card
// number, even if a list names the same card on more than one line.
export function validateDeck(deck, cards) {
  const leader = cards[deck.leader];
  if (!leaders.has(deck.leader) || leader?.k !== 'L') throw new Error('Choose an Arena Leader.');
  const counts = new Map();
  let total = 0;
  for (const [count, id] of deck.cards) {
    const card = cards[id];
    if (!card || !playable(card)) throw new Error(`${id} is outside the Arena card pool.`);
    if (!leader.col.includes(card.col)) throw new Error(`${id} does not match your Leader’s color.`);
    if (!Number.isInteger(count) || count < 1) throw new Error(`Invalid copy count for ${id}.`);
    const copies = (counts.get(id) || 0) + count;
    if (copies > 4) throw new Error(`Use at most four copies of ${id}.`);
    counts.set(id, copies);
    total += count;
  }
  if (total !== 50) throw new Error(`The main deck needs exactly 50 cards. It has ${total}.`);
}
