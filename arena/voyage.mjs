import { decks, poolFor, validateDeck } from './decks.mjs';

// Independent streams keep previews, reloads and skipped rewards from changing
// the chart or a future opponent's deal. All saved state is plain JSON.
function random(seed, channel) {
  let n = (seed ^ Math.imul(channel, 0x9e3779b9)) >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let x = Math.imul(n ^ n >>> 15, 1 | n);
    x ^= x + Math.imul(x ^ x >>> 7, 61 | x);
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}

function shuffle(values, rand) {
  const list = values.slice();
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function dailySeed(date = new Date()) {
  return Number(date.toISOString().slice(0, 10).replaceAll('-', ''));
}

export function startVoyage(seed, daily = false) {
  if (!Number.isInteger(seed)) throw new Error('A voyage needs an integer seed.');
  const leaders = [...new Set(decks.map(d => d.leader))];
  return {
    version: 1, seed: seed >>> 0, daily, phase: 'leader',
    leaderChoices: shuffle(leaders, random(seed, 0)).slice(0, 3),
    leader: null, picks: [], deck: null, wins: 0, encounter: null, history: [],
  };
}

const early = c => c.k === 'C' && c.cost <= 2;
const attacker = c => c.fx?.includes('[When Attacking]');
const guard = c => c.ctr >= 2000 || c.fx?.includes('[Blocker]') || c.fx?.includes('[Counter]');
const force = c => c.pow >= 5000 && c.cost <= 5;
const tactics = c => (c.fx || c.tr) && !attacker(c) && !guard(c);
const themes = [
  ['Broadside', 'Fire off effects when attacking.', attacker],
  ['Vanguard', 'Put low-cost Characters on the field early.', early],
  ['Hold the line', 'Defend with Blockers and strong Counters.', guard],
  ['Boarding party', 'Send in affordable 5,000+ power attackers.', force],
  ['Heavy hitters', 'Finish with 7,000+ power.', c => c.pow >= 7000],
  ['Trick shots', 'Use special abilities and Life Triggers.', tactics],
];

// These offers teach a line that is possible using cards in the pack itself.
// Use base card numbers since several characters have multiple versions.
const combos = [
  ['All hands', 'Brook can pass two spent DON!! to Karoo for a 5,000 attack.', 'ST21-012', 'ST01-003'],
  ['Lookout', 'Revealing Franky gives Nami +3,000 when she attacks.', 'OP04-011', 'ST01-010'],
  ['Ambush', 'Rest a small Character with Zoro before playing Killer.', 'ST12-008', 'ST02-005'],
  ['Double watch', 'Attack with Apoo, then Raizo to draw a card.', 'ST02-008', 'OP01-052'],
  ['Resupply', 'Haruta and Love-Love Mellow refill a small hand.', 'OP13-045', 'ST03-017'],
  ['Riptide', 'Return two Characters with Weevil and Sables.', 'OP08-042', 'ST03-015'],
  ['Full sail', 'At low Life, Zoro-Juurou can enable San-Gorou’s draw.', 'OP05-067', 'ST18-003'],
  ['Power surge', 'Both Events add DON!! while you draw or score a K.O.', 'ST04-014', 'ST04-015'],
  ['Broadside trap', 'Sengoku lowers a target’s cost for Gum-Gum Pistol.', 'ST06-005', 'ST08-015'],
  ['Open fire', 'Give Tashigi a DON!! to lower costs for Gum-Gum Pistol.', 'OP02-105', 'ST08-015'],
  ['Breakthrough', 'Rest a small Blocker with Usopp, then rush with Momonga.', 'ST29-002', 'OP18-111'],
  ['Last line', 'Give DON!! to Kaido and Fuza for a last-Life stand.', 'ST09-004', 'OP07-106'],
];

// Keep Leaders whose ability needs a particular crew, cost or timing viable.
const returnDon = c => c.k === 'C' && c.fx?.includes('DON!! −');
const supports = {
  'OP01-031': ['Spend a Wano card to ready DON!! with Oden.', c => c.ty.includes('Land of Wano')],
  'OP08-021': ['Keep a Minks Character in play for Carrot.', c => c.ty.includes('Minks')],
  'OP02-071': ['Return DON!! to power up Magellan.', returnDon],
  'OP06-042': ['Return DON!! to draw with Reiju.', returnDon],
  'OP04-058': ['Use Blast Breath to put Crocodile’s ability to work.', c => c.id === 'ST04-016'],
  'OP13-004': ['Play an 8-cost or larger Character for Sabo.', c => c.k === 'C' && c.cost >= 8],
  'OP01-061': ['Use a K.O. effect to gain DON!! with Kaido.', c => ['ST04-015', 'ST34-005'].includes(c.id)],
  'OP07-038': ['Remove a Character to trigger Hancock’s draw.', c => c.fx?.includes('Return up to')],
};

function tally(ids) {
  const counts = new Map();
  for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
  return Array.from(counts, ([id, count]) => [count, id]);
}

function packages(run, cards, owned, size, rand) {
  const full = new Set(tally(owned).filter(([count]) => count >= 4).map(([, id]) => id));
  const pool = poolFor(run.leader, cards).filter(id => !full.has(id))
    .filter(id => id !== 'OP01-046' || run.leader === 'OP01-031')
    .filter(id => id !== 'OP12-112' || cards[run.leader].col.length > 1)
    .map(id => cards[id]);
  const available = shuffle(themes.filter(([, , test]) => pool.some(test)), rand);
  const support = supports[run.leader];
  if (support && pool.some(support[1]) && (size === 1 || run.picks.length % 2 === 1)) {
    available.splice(Math.floor(rand() * 3), 0, ['Captain’s choice', ...support]);
  } else if (size > 1 && (size < 5 || run.picks.length % 4 === 0)) {
    const ids = new Set(pool.map(c => c.id));
    const combo = shuffle(combos, rand).find(([, , a, b]) => ids.has(a) && ids.has(b));
    if (combo) {
      const [name, description, a, b] = combo;
      available.splice(Math.floor(rand() * 3), 0, [name, description, c => c.id === a || c.id === b]);
    }
  }
  // Put together three distinct specialties. A draft package also covers
  // early plays, damage, and an attack effect while copies are available.
  const shown = new Set();
  return available.slice(0, 3).map(([name, description, test]) => {
    const order = shuffle(pool, rand);
    const ids = [];
    function add(match) {
      const eligible = c => !ids.includes(c.id) && match(c);
      const card = order.find(c => !shown.has(c.id) && eligible(c)) || order.find(eligible);
      if (card) ids.push(card.id);
    }
    add(test);
    if (size > 1) add(test);
    if (size === 5) {
      for (const role of [early, attacker, force, guard]) {
        if (ids.length < size && !ids.some(id => role(cards[id]))) add(role);
      }
    }
    for (let slot = ids.length; slot < size; slot++) {
      add(c => c.fx || c.tr);
      if (ids.length === slot) add(() => true);
    }
    ids.forEach(id => shown.add(id));
    return { name, description, ids };
  });
}

export function offers(run, cards) {
  if (run.phase !== 'draft') return [];
  return packages(run, cards, run.picks.flatMap(p => p.ids), 5, random(run.seed, 1 + run.picks.length));
}

const rivals = {
  raider: ['The Raider', 'R', 'Attacks early. Keep a cheap Blocker ready.'],
  merchant: ['The Merchant', 'U', 'Builds a hand and returns your crew. Spread out your threats.'],
  duelist: ['The Duelist', 'G', 'Lines up a finishing attack. Hold a Counter in reserve.'],
  fortress: ['The Fortress', 'Y', 'Protects the last Life. Save several attacks for one turn.'],
  admiral: ['The Admiral', 'B', 'Picks off low-cost Characters. Keep reinforcements in hand.'],
  emperor: ['The Emperor', null, 'Switches tactics. Watch your Life and the size of your hand.'],
};
// The final captain can pilot several proven lists, telegraphed on the chart.
const championship = new Set(['straw-hat-rush', 'second-wind', 'knockout', 'last-stand', 'three-swords', 'rising-flame']);
const ports = {
  shipyard: ['Shipyard · Refine one card', 1],
  merchant: ['Merchant port · Trade two cards', 2],
  training: ['Training island · Solve a puzzle to trade three cards', 3],
};

// Preview any of the six stops without advancing the voyage. Each specialist
// has a preferred deck color. Each of the three ports appears twice.
export function routes(run, cards, wins = run.wins) {
  if (!Number.isInteger(wins) || wins < 0 || wins >= 6) return [];
  const chart = random(run.seed, 20);
  const [first, second, boss1] = shuffle(['raider', 'duelist', 'merchant'], chart);
  const [veteran, boss2] = shuffle(['admiral', 'fortress'], chart);
  const stops = [[first, second], [boss1], [veteran, first], [boss2], [second, veteran], ['emperor']];
  const harbors = shuffle(Object.keys(ports), chart);
  // Reserve the Emperor first, then the smallest color pools, so a dual-color
  // pick never leaves another rival without a unique Leader. Include both
  // forks so the chart always matches the previews.
  const schedule = stops.map((line, round) => line.map((rival, index) => {
    const color = rivals[rival][1];
    const pool = decks.filter(d => color ? cards[d.leader].col.includes(color) : championship.has(d.id));
    return { rival, pool, rand: random(run.seed, 30 + round * 2 + index), priority: color ? pool.length : 0 };
  }));
  const shown = new Set();
  for (const slot of schedule.flat().sort((a, b) => a.priority - b.priority)) {
    const options = slot.pool.filter(deck => !shown.has(deck.leader));
    slot.deck = options[Math.floor(slot.rand() * options.length)];
    shown.add(slot.deck.leader);
  }
  const boss = wins % 2 === 1;
  const sea = Math.floor(wins / 2);
  return schedule[wins].map(({ rival, deck, rand }, index) => {
    const [name, , description] = rivals[rival];
    const port = boss ? null : harbors[(sea + index) % 3];
    const reward = port ? ports[port][0] : wins === 5 ? 'Complete the voyage' : 'Open the next sea';
    return { rival, name, description, port, reward, boss, hard: sea > 0, deck,
      seed: Math.floor(rand() * 4294967296) };
  });
}

function mainCards(deck) {
  return deck.cards.flatMap(([n, id]) => Array(n).fill(id));
}

export function upgrades(run, cards) {
  if (run.phase !== 'port') return [];
  const owned = mainCards(run.deck);
  const size = ports[run.encounter.port][1];
  const rand = random(run.seed, 50 + run.wins);
  return packages(run, cards, owned, size, rand).map(pack => {
    // Prefer a similar cost and keep the crew's existing effects where possible.
    const choices = shuffle(owned.filter(id => !pack.ids.includes(id)), rand);
    const remove = pack.ids.map(id => {
      const score = c => (cards[c].fx ? 5 : 0) + Math.abs(cards[c].cost - cards[id].cost);
      choices.sort((a, b) => score(a) - score(b));
      return choices.shift();
    });
    return { ...pack, remove };
  });
}

function select(values, index) {
  if (!Number.isInteger(index) || !values[index]) throw new Error('Choose an available option.');
  return values[index];
}

function buildDeck(leader, ids, cards) {
  const stock = decks.find(d => d.leader === leader);
  const deck = { ...stock, custom: true, cards: tally(ids) };
  validateDeck(deck, cards);
  return deck;
}

export function transition(run, action, cards) {
  const { type, index } = action;
  switch (run.phase) {
    case 'leader':
      if (type === 'leader') return { ...run, leader: select(run.leaderChoices, index), phase: 'draft' };
      break;
    case 'draft':
      if (type === 'pick') {
        const picks = [...run.picks, select(offers(run, cards), index)];
        if (picks.length < 10) return { ...run, picks };
        return { ...run, picks, deck: buildDeck(run.leader, picks.flatMap(p => p.ids), cards), phase: 'map' };
      }
      break;
    case 'map':
      if (type === 'sail') return { ...run, encounter: select(routes(run, cards), index), phase: 'battle' };
      break;
    case 'battle':
      if (type === 'result' && typeof action.won === 'boolean') {
        const history = [...run.history, { ...run.encounter, won: action.won }];
        if (!action.won) return { ...run, history, phase: 'lost' };
        const wins = run.wins + 1;
        if (wins === 6) return { ...run, wins, history, phase: 'won' };
        if (run.encounter.port) return { ...run, wins, history, phase: 'port' };
        return { ...run, wins, history, phase: 'map', encounter: null };
      }
      break;
    case 'port':
      if (type === 'skip') return { ...run, phase: 'map', encounter: null };
      if (type === 'swap') {
        if (run.encounter.port === 'training' && action.solved !== true)
          throw new Error('Solve the training puzzle to unlock trades.');
        const pack = select(upgrades(run, cards), index);
        const owned = mainCards(run.deck);
        for (const id of pack.remove) owned.splice(owned.indexOf(id), 1);
        const deck = buildDeck(run.leader, [...owned, ...pack.ids], cards);
        return { ...run, phase: 'map', deck, encounter: null };
      }
  }
  throw new Error('That action is not available on this voyage.');
}
