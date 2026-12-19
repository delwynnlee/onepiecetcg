// Explicitly supported effects. Limits are inclusive, DON!! thresholds are
// checked when an attack is declared, before Blockers and Counter Events.
const rest = (cost, don = 0) => ({ kind: 'rest', cost, don });
const ko = (limits, don = 0) => ({ kind: 'ko', ...limits, don });
const cutCost = (amount, don = 0) => ({ kind: 'lowerCost', amount, don });
const cutPower = (amount, don = 0) => ({ kind: 'lowerPower', amount, don });
const bounce = (cost, don = 0) => ({ kind: 'return', cost, don });

export const onPlay = {
  'ST16-004': ko({ rested: true }),
  'OP13-013': ko({ power: 0 }),
  'OP02-011': ko({ power: 3000 }),
  'OP05-010': ko({ power: 1000 }),
  'OP06-007': ko({ power: 10000 }),
  'EB01-049': ko({ cost: 2 }),
  'OP01-054': ko({ cost: 4, rested: true }),
  'OP15-036': ko({ cost: 4, rested: true }),
  'OP03-034': ko({ cost: 2, rested: true }),
  'OP09-009': { kind: 'trash', power: 6000 },
  'EB01-015': rest(2),
  'OP01-033': rest(4),
  'OP01-048': rest(3),
  'P-063': rest(1),
  'OP15-027': { kind: 'rest', attached: true },
  'ST06-008': cutCost(4),
  'ST06-010': cutCost(3),
  'ST08-008': cutCost(2),
  'OP10-046': bounce(5),
  'P-043': bounce(3),
  'ST03-014': bounce(3),
  'OP04-015': cutPower(2000),
  'OP07-012': cutPower(1000),
  'OP10-015': cutPower(1000),
  'P-017': cutPower(2000),
  'ST35-002': cutPower(3000),
  'P-020': { kind: 'boost', amount: 1000 },
};

export const onAttack = {
  'P-026': cutCost(3),
  'OP02-103': cutCost(2, 1),
  'OP02-096': cutCost(4),
  'OP05-041': cutCost(1),
  'OP07-079': { ...cutCost(1), mill: 2 },
  'OP02-115': ko({ cost: 0 }, 2),
  'OP01-017': ko({ power: 3000 }, 1),
  'OP02-017': ko({ power: 2000 }, 2),
  'OP04-013': ko({ power: 4000 }, 1),
  'OP07-011': ko({ power: 2000 }, 1),
  'P-019': ko({ power: 3000 }, 1),
  'ST21-010': ko({ power: 4000 }, 2),
  'OP15-018': ko({ power: 3000, attached: true }),
  'ST34-005': ko({ base: 2000, giveBack: 1 }),
  'OP02-034': rest(2, 1),
  'OP01-035': { ...rest(5, 1), once: true },
  'OP05-049': bounce(3, 1),
  'OP05-048': { kind: 'bottom', cost: 2, don: 1 },
  'OP03-011': cutPower(2000, 1),
  'OP05-014': cutPower(2000, 1),
  'ST10-005': cutPower(2000, 1),
  'OP09-003': cutPower(2000),
  'OP17-011': cutPower(4000, 2),
  'OP15-036': ko({ cost: 4, rested: true }),
  'OP05-023': ko({ cost: 3, rested: true }, 1),
  'ST01-005': { kind: 'boost', amount: 1000, don: 1, excludeSelf: true },
  'ST05-006': { kind: 'draw', amount: 2, giveBack: 2 },
};

export const lifeTrigger = {
  'OP12-104': ko({ cost: 4 }),
  'P-042': ko({ cost: 4 }),
  'OP12-109': { ...ko({ cost: 1 }), keep: true },
  'ST09-002': { ...rest(2), keep: true },
};

// A search can either trash the unchosen cards or put them on the bottom
// of the deck. `count` comes from the print, never from the deck's Leader.
const bottom = (count, group, exclude, color) => ({ count, group, exclude, color, bottom: true });
export const searchOnPlay = {
  'EB02-017': bottom(5, 'Straw Hat Crew', 'Nami'),
  'EB05-037': bottom(3, 'Animal Kingdom Pirates'),
  'OP01-016': bottom(5, 'Straw Hat Crew', 'Nami'),
  'OP02-058': bottom(5, 'Impel Down', 'Buggy', 'U'),
  'OP02-083': bottom(5, 'Impel Down', 'Hannyabal', 'P'),
  'OP03-062': bottom(5, 'Water Seven', 'Kokoro'),
  'OP04-051': bottom(5, 'Animal Kingdom Pirates', "Who's.Who"),
  'OP05-015': bottom(5, 'Revolutionary Army', 'Belo Betty'),
  'OP06-025': bottom(4, 'Fish-Man or Merfolk', 'Camie'),
  'OP06-050': bottom(5, 'Navy', 'Tashigi'),
  'OP07-046': bottom(5, 'The Seven Warlords of the Sea'),
  'OP08-034': bottom(5, 'Minks', 'Wanda'),
  'OP08-080': bottom(5, 'Animal Kingdom Pirates', 'Queen'),
  'OP09-002': bottom(5, 'Red-Haired Pirates'),
  'OP10-004': bottom(5, 'Punk Hazard', 'Vergo'),
  'OP10-111': bottom(5, 'Supernovas', 'Monkey.D.Luffy'),
  'OP12-006': bottom(5, 'Monkey.D.Luffy or red Event'),
  'OP12-071': bottom(4, 'Sanji or Event'),
  'OP12-108': bottom(5, 'Trafalgar Law'),
  'OP15-040': bottom(3, 'Dressrosa'),
  'OP15-108': bottom(3, 'Sky Island'),
  'OP16-064': bottom(5, 'Navy', 'Koby'),
  'OP16-072': bottom(5, 'Impel Down'),
  'OP17-113': bottom(3, 'Big Mom Pirates'),
  'ST18-004': bottom(5, 'Straw Hat Crew', null, 'P'),
  'ST30-002': bottom(5, '6,000 power Character'),
  'ST34-003': bottom(3, 'Big Mom Pirates'),
  'OP03-089': { group: 'Navy', exclude: 'Brannew' },
  'OP04-092': { group: 'Dressrosa', exclude: 'Rebecca' },
  'OP17-089': { group: 'Elbaph' },
  'OP17-080': { group: 'Elbaph' },
};

export function searchMatch(source, card) {
  const { color, group, exclude } = searchOnPlay[source];
  if (exclude === card.n || (color && color !== card.col)) return false;
  switch (source) {
    case 'OP12-006': return card.n === 'Monkey.D.Luffy' || (card.col === 'R' && card.k === 'E');
    case 'OP12-071': return card.n === 'Sanji' || card.k === 'E';
    case 'OP12-108': return card.n === 'Trafalgar Law';
    case 'OP06-025': return card.ty.includes('Fish-Man') || card.ty.includes('Merfolk');
    case 'ST30-002': return card.k === 'C' && card.pow === 6000;
    default: return card.ty.includes(group);
  }
}

export const drawOnPlay = {
  'EB01-023': 1, 'OP04-045': 1, 'OP07-044': 1, 'OP13-041': 2, 'OP02-096': 1, 'OP07-054': 1,
};

export const koDraw = { 'PRB02-008': 2, 'OP01-080': 1, 'OP04-049': 1, 'EB05-022': 2, 'OP10-005': 1 };

// Each entry here has its own condition or timing in the engine.
const special = [
  'EB01-014', 'EB01-058', 'EB02-005', 'EB02-026', 'OP01-032', 'OP01-072', 'OP01-109',
  'OP02-019', 'OP03-053', 'OP06-085', 'OP06-088', 'OP07-087', 'OP10-038', 'OP13-034',
  'OP13-051', 'OP13-054', 'OP13-056', 'OP14-026', 'OP15-006', 'OP15-051', 'P-034',
  'P-044', 'P-102', 'PRB02-011', 'ST30-003', 'ST38-006', 'OP05-070', 'OP08-013',
  'P-001', 'P-007', 'P-025', 'P-052', 'P-054', 'ST13-011', 'ST14-012', 'ST38-009',
  'OP03-032', 'OP14-051', 'ST21-004', 'OP17-094',
  'OP13-030', 'OP13-005', 'OP05-050', 'OP05-118', 'OP16-051', 'P-031', 'ST05-002',
  'OP01-095', 'P-097', 'OP16-069', 'ST04-006', 'OP07-107', 'OP15-103', 'OP12-112',
  'OP01-034', 'OP16-053', 'OP02-111', 'OP09-027', 'OP07-034', 'OP01-046', 'P-037',
  'OP15-005', 'OP03-002', 'OP06-055', 'OP18-106', 'P-028', 'OP16-027', 'OP18-098',
  'ST37-008', 'OP10-094', 'OP14-023', 'OP17-002', 'OP03-079', 'P-006', 'OP04-027',
  'OP02-029', 'OP04-029', 'ST24-003', 'ST21-002', 'OP01-113', 'OP02-100', 'ST02-003',
  'OP01-021', 'OP02-014', 'P-003', 'P-010', 'EB01-022', 'OP08-093',
];
export const implemented = new Set([
  ...Object.keys(onPlay), ...Object.keys(onAttack), ...Object.keys(lifeTrigger),
  ...Object.keys(drawOnPlay), ...Object.keys(koDraw), ...Object.keys(searchOnPlay), ...special,
]);

export function actionLabel(rule, target) {
  const text = {
    ko: 'K.O.', trash: 'Trash', return: 'Return to hand', bottom: 'Send to bottom of deck',
    rest: 'Rest', lowerCost: '−' + rule.amount + ' cost', lowerPower: '−' + rule.amount + ' power',
    boost: '+' + rule.amount + ' power', draw: 'Draw ' + rule.amount,
  }[rule.kind];
  const cost = rule.mill ? 'Trash ' + rule.mill + ' from deck → '
    : rule.giveBack ? 'DON!! −' + rule.giveBack + ' → ' : '';
  return cost + text + (target ? ' · ' + target : '');
}
