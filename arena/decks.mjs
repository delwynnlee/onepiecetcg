// Arena practice lists. Each pair is [copies, card number], excluding the Leader and DON!!
export const decks = [
  {
    id: 'straw-hat-rush', name: 'Straw Hat Rush', style: 'Aggro', leader: 'ST01-001',
    blurb: 'Give spent DON!! to your crew and send Rush attackers straight into battle.',
    cards: [
      [3, 'ST01-003'], [4, 'ST01-006'], [4, 'ST01-014'], [3, 'ST01-004'],
      [4, 'ST21-005'], [3, 'ST21-007'], [2, 'ST01-017'], [4, 'ST01-008'],
      [2, 'ST01-013'], [4, 'OP01-025'], [3, 'ST01-010'], [3, 'ST01-015'],
      [2, 'OP10-013'], [4, 'OP11-003'], [4, 'ST01-012'], [1, 'P-016'],
    ],
  },
  {
    id: 'second-wind', name: 'Second Wind', style: 'Midrange', leader: 'ST02-001',
    blurb: 'Save three DON!! and a card in hand so Kid can attack twice in one turn.',
    cards: [
      [3, 'ST02-012'], [4, 'ST02-004'], [4, 'ST02-008'], [3, 'ST02-011'],
      [4, 'ST02-016'], [2, 'OP01-053'], [2, 'OP01-037'], [4, 'ST02-002'],
      [4, 'ST02-005'], [2, 'OP02-038'], [3, 'ST02-006'], [3, 'OP01-045'],
      [3, 'OP12-023'], [2, 'OP02-039'], [3, 'OP07-028'], [4, 'ST02-013'],
    ],
  },
  {
    id: 'desert-storm', name: 'Desert Storm', style: 'Tempo', leader: 'ST03-001',
    blurb: 'Return expensive Characters to hand and strike before your opponent can replay them.',
    cards: [
      [4, 'ST03-008'], [3, 'ST03-011'], [4, 'ST03-006'], [2, 'OP01-082'],
      [4, 'ST03-017'], [4, 'ST03-002'], [4, 'ST03-013'], [3, 'ST03-012'],
      [3, 'OP02-054'], [4, 'ST03-015'], [3, 'ST38-002'], [3, 'OP09-055'],
      [2, 'OP12-049'], [2, 'OP12-050'], [2, 'OP02-055'], [3, 'ST03-009'],
    ],
  },
  {
    id: 'onigashima', name: 'Onigashima', style: 'Ramp', leader: 'ST04-001',
    blurb: 'Build up DON!! with Onigashima Island, then spend seven to trash an opposing Life card.',
    cards: [
      [3, 'ST04-009'], [4, 'ST04-016'], [3, 'ST04-007'], [4, 'ST04-011'],
      [3, 'OP01-100'], [2, 'OP01-104'], [4, 'ST04-013'], [4, 'ST04-017'],
      [3, 'ST04-012'], [3, 'ST04-014'], [3, 'OP01-107'], [2, 'OP12-076'],
      [4, 'ST04-015'], [3, 'OP17-070'], [3, 'OP01-092'], [2, 'OP18-062'],
    ],
  },
  {
    id: 'knockout', name: 'Knockout', style: 'Control', leader: 'ST08-001',
    blurb: 'K.O. small Characters to power up Luffy, then attack with your Leader last.',
    cards: [
      [3, 'ST06-003'], [4, 'ST08-003'], [3, 'ST06-007'], [4, 'ST06-014'],
      [2, 'OP02-104'], [3, 'ST08-007'], [4, 'ST06-013'], [4, 'ST08-015'],
      [4, 'OP04-089'], [3, 'ST08-012'], [3, 'ST06-011'], [4, 'ST08-010'],
      [3, 'OP15-089'], [2, 'ST14-013'], [2, 'OP11-093'], [2, 'OP12-082'],
    ],
  },
  {
    id: 'last-stand', name: 'Last Stand', style: 'Defense', leader: 'ST09-001',
    blurb: 'At two Life or less, keep a DON!! on Yamato for extra power on defense.',
    cards: [
      [3, 'OP03-101'], [4, 'ST09-006'], [3, 'OP03-107'], [2, 'OP04-113'],
      [4, 'ST07-007'], [4, 'ST09-011'], [3, 'ST09-009'], [4, 'OP17-107'],
      [3, 'OP14-106'], [3, 'ST09-003'], [4, 'ST09-004'], [4, 'ST09-013'],
      [2, 'ST29-010'], [2, 'OP12-106'], [3, 'OP18-111'], [2, 'OP14-101'],
    ],
  },
];

const leaders = new Set(decks.map(deck => deck.leader));
const pool = new Set(decks.flatMap(deck => deck.cards.map(([, id]) => id)));

// Apply the same restrictions to built-in lists and user edits. Count by card
// number, even if a list names the same card on more than one line.
export function validateDeck(deck, cards) {
  const leader = cards[deck.leader];
  if (!leaders.has(deck.leader) || leader?.k !== 'L') throw new Error('Choose an Arena Leader.');
  const counts = new Map();
  let total = 0;
  for (const [count, id] of deck.cards) {
    const card = cards[id];
    if (!pool.has(id) || !['C', 'E', 'S'].includes(card?.k)) throw new Error(`${id} is outside the Arena card pool.`);
    if (card.col !== leader.col) throw new Error(`${id} does not match your Leader’s color.`);
    if (!Number.isInteger(count) || count < 1) throw new Error(`Invalid copy count for ${id}.`);
    const copies = (counts.get(id) || 0) + count;
    if (copies > 4) throw new Error(`Use at most four copies of ${id}.`);
    counts.set(id, copies);
    total += count;
  }
  if (total !== 50) throw new Error(`The main deck needs exactly 50 cards. It has ${total}.`);
}
