import { art, icon } from './views.mjs';

// Positions are percentages of the two base prints. All the information is
// also in the lesson text so it works without the remote card images.
const parts = [
  {
    name: 'Cost', box: [1, 1, 16, 11], title: 'What does it cost?',
    value: '2', location: 'Top left',
    text: 'Meet Nami, a <b>Character</b> you can play from your hand. <b>DON!!</b> is the energy you use to play cards. The number in the top left tells you how much to spend.',
    ask: 'You have 3 DON!! ready. How many are left after you play Nami?',
    answers: ['1 DON!!', '2 DON!!'], right: 0,
    retry: '2 is the price. Start with 3 and subtract the cost.',
    why: 'You spend 2 and keep 1 ready for another move.',
  },
  {
    name: 'Power', box: [66, 0, 31, 8], title: 'Who wins the battle?',
    value: '3,000', location: 'Top right',
    text: 'Compare the <b>power</b> of the attacker and defender. The attacker wins ties. The green symbol beside the number is Nami’s <b>attribute</b>, Wisdom. Some effects check it.',
    ask: 'Nami attacks a defender with 3,000 power. Who wins?',
    answers: ['The defender', 'Nami'], right: 1,
    retry: 'To stop an attack the defender needs strictly higher power.',
    why: '3,000 ties 3,000, so the attack gets through.',
  },
  {
    name: 'Counter', box: [2, 32, 9, 28], title: 'Defend from your hand',
    value: '+1,000', location: 'Left edge',
    text: 'Instead of playing Nami, you can discard her <b>from your hand</b> when defending. Add her <b>Counter</b> to your defender’s power for this battle. It costs no DON!!',
    ask: 'Your Leader has 5,000 power. What happens if you discard Nami to defend?',
    answers: ['6,000 this battle', '6,000 permanently'], right: 0,
    retry: 'A Counter wears off when this battle ends.',
    why: 'Your Leader goes back to 5,000 after the battle.',
  },
  {
    name: 'Effect', box: [5, 61, 90, 21], title: 'Read the timing first',
    value: 'When Attacking', location: 'Text box',
    text: 'The blue label tells you <b>when</b> to act. As Nami attacks, reveal your top card. A Character with at least 6,000 power gives her +3,000 for the turn. Put the card on the bottom either way.',
    ask: 'When do you reveal the top card?',
    answers: ['Only after a hit', 'As she attacks'], right: 1,
    retry: 'Nami can power up before the defender gets to respond.',
    why: 'She could go from 3,000 to 6,000 before the fight!',
  },
  {
    name: 'Card type', box: [2, 83, 94, 15], title: 'Know your crew',
    value: 'Character', location: 'Bottom strip',
    text: 'Above Nami’s name is her card type. A <b>Character</b> can fight, an <b>Event</b> is a one-time action and a <b>Stage</b> stays to support you. Below are her groups, Alabasta and Straw Hat Crew. OP04-011 identifies this card.',
    ask: 'An effect helps the Straw Hat Crew. Does Nami qualify?',
    answers: ['Yes', 'No'], right: 0,
    retry: 'A card can belong to more than one group. Check below her name.',
    why: 'Both groups count. The red frame also tells you her color.',
  },
  {
    name: 'Leader Life', box: [82, 83, 12, 9], title: 'Protect your Leader',
    value: '5 Life', location: 'Lower right',
    text: 'Luffy is your <b>Leader</b>. He starts on the field for free and stays there. His Life number tells you to set aside 5 face-down cards. Each point of damage usually moves one into your hand.',
    ask: 'You take your last Life card. When do you lose to damage?',
    answers: ['Immediately', 'On the next hit'], right: 1,
    retry: 'You can still defend and fight back at zero Life.',
    why: 'Hit the opposing Leader at zero Life to win.',
  },
];

const drills = [
  ['Spend to play', 'You have <b>3 active DON!!</b> cards. Active means upright and ready. These come from a separate deck of 10. Play Nami by turning 2 sideways.', 'Play Nami · 2 DON!!'],
  ['Rested means used', 'The 2 sideways cards are <b>rested</b>. You can’t spend them again right now. Give the last active DON!! to Luffy. Each <b>attached</b> DON!! adds 1,000 power during your turn.', 'Give 1 DON!! to Luffy'],
  ['Power for one turn', 'Luffy has <b>6,000 power</b>. His attached DON!! is tucked under him, so you can’t also spend it. End your turn to see what stays and what changes.', 'End turn'],
  ['Their turn', 'Luffy is back to <b>5,000</b>. His DON!! stays attached, but the bonus is off. At the start of your turn, <b>Refresh</b> returns attached DON!! and turns rested cards upright.', 'Refresh your cards'],
  ['Ready again', 'All 3 DON!! are active again. In a match you next draw a card and gain 2 more DON!! while supplies last. The first player starts with just 1 and skips their first draw.', 'Start guided match'],
];
export const donStart = parts.length;
export const lastStep = donStart + drills.length - 1;

function diagram(cards, step) {
  const leader = step === parts.length - 1;
  const c = cards[leader ? 'ST01-001' : 'OP04-011'];
  return `<div class="diagram">
    <div class="print">${art(c)}
      ${parts.map(({ name, value, box: [x,y,w,h] }, i) => {
        if (leader !== (i === parts.length - 1)) return '';
        return `<button class="hotspot" data-act="learn" data-n="${i}" aria-label="${name} · ${value}" aria-pressed="${step === i}"
          style="left:${x}%;top:${y}%;width:${w}%;height:${h}%">
          <span>${i+1}</span><b>${value}</b></button>`;
      }).join('')}
    </div>
    <div class="caption"><i class="dot" style="--tint:var(--red)"></i>${c.n} · ${c.id}</div>
  </div>`;
}

function check(part, step, answer, next) {
  const correct = answer === part.right;
  return `<div class="quick">
    <b>${part.ask}</b>
    ${correct ? `<p class="correct">${icon('check')} ${part.why}</p>
        <button class="pill pill-solid" data-act="learn" data-n="${step + 1}">${next} →</button>`
      : `<div class="answers">${part.answers.map((text,i) =>
        `<button class="pill" data-act="answer" data-n="${i}" aria-pressed="${answer === i}">${text}</button>`).join('')}</div>
        ${answer == null ? '' : `<p class="retry">${part.retry}</p>`}`}
  </div>`;
}

function practice(cards, n) {
  const boosted = n === 2;
  const attached = boosted || n === 3;
  const spent = n > 0 && n < 4;
  const active = attached ? 0 : spent ? 1 : 3;
  return `<div class="diagram practice">
    <div class="pair">
      <div>${attached ? '<span class="tucked">DON!!</span>' : ''}${art(cards['ST01-001'])}
        <b>Luffy · ${boosted ? '<em>6,000</em>' : '5,000'}</b></div>
      <div>${art(cards['OP04-011'])}<b>Nami · ${n ? 'In play' : 'In hand'}</b></div>
    </div>
    <div class="tokens">${[0,1,2].map(i => {
      const state = i < 2 && spent ? 'Rested' : i === 2 && attached ? 'Attached' : 'Active';
      return `<div class="token ${state}"><i>DON!!</i><b>${state}</b></div>`;
    }).join('')}</div>
    <div class="caption">${n === 3 ? 'Opponent’s turn' : 'Your turn'} · ${active} of 3 DON!! ready</div>
  </div>`;
}

export function basics(cards, step, answer, review) {
  const part = parts[step], n = step - donStart;
  const [title, text, action] = part ? [part.title, part.text] : drills[n];
  const next = parts[step + 1]?.name || 'Try DON!!';
  const finish = review ? 'Back to match' : 'Skip to match';
  return `<section class="basics">
    <div class="line toolbar">
      <button class="plain" data-act="lobby">${icon('back')} Lobby</button>
      <button class="plain" data-act="glossary">Game terms</button>
      <button class="plain" data-act="lesson">${finish} →</button>
    </div>
    <div class="workshop">
      <header><div class="kicker">Play tutorial</div>
        <h1 tabindex="-1">${part ? 'Anatomy of a card' : 'How DON!! works'}</h1>
      </header>
      ${part ? diagram(cards, step) : practice(cards, n)}
      <div class="guide">
        ${part ? `<div class="topics">${parts.map((item,i) => `<button data-act="learn" data-n="${i}" aria-pressed="${step === i}"><span>${i+1}</span>${item.name}</button>`).join('')}</div>`
          : `<div class="kicker">Practice · ${n+1} of ${drills.length}</div>`}
        <div aria-live="polite" aria-atomic="true">
          ${part ? `<div class="part-value">${part.location} <b>${part.value}</b></div>` : ''}
          <h2 tabindex="-1">${title}</h2>
          <p>${text}</p>
          ${part ? check(part,step,answer,next) :
            `<button class="pill pill-solid" ${step === lastStep ? 'data-act="lesson"' : `data-act="learn" data-n="${step+1}"`}>${review && step === lastStep ? finish : action} →</button>`}
        </div>
        <div class="line guide-nav">
          ${step ? `<button class="plain" data-act="learn" data-n="${step-1}">${icon('back')} ${!n ? 'Card guide' : 'Back'}</button>` : '<span></span>'}
          ${part ? `<button class="plain" data-act="learn" data-n="${donStart}">DON!! practice →</button>`
            : '<button class="plain" data-act="learn" data-n="0">Review card</button>'}
        </div>
      </div>
    </div>
  </section>`;
}
