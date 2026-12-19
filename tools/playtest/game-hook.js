// Appended by the game build and private server, in the Arena module's scope.
let held = false, afterReport;
window.playtestTransition = (fn, ms) => setTimeout(() => {
  if (held) afterReport = fn;
  else fn();
}, ms);

const describeDeck = d => d && ({ leader:d.leader, cards:d.cards.map(([n,id])=>[n,id]) });
window.playtestGame = {
  pause() {
    held = true;
    stopTimer();
  },
  resume() {
    held = false;
    if (afterReport) {
      const fn = afterReport;
      afterReport = null;
      fn();
    }
    schedule();
  },
  state() {
    const context = voyage?.snapshot() || {};
    const { run, exercise, scenario } = context;
    const result = {};
    if (['course','training','battle'].includes(scenario) && run) {
      result.voyage = { seed:run.seed, daily:run.daily, wins:run.wins, phase:run.phase,
        rival:run.encounter?.rival, leader:run.leader, picks:run.picks.map(p=>p.ids), deck:describeDeck(run.deck) };
    }
    if (root.dataset.view==='trial' && exercise) {
      result.trial = { puzzle:exercise.index, card:exercise.id, steps:exercise.path.slice(-32) };
    }
    if (rulebook && !rulebook.hidden) return result;
    if (root.querySelector('.basics')) result.step = cardStep;
    if (lesson) result.lesson = lessonPath.slice();
    if (game && record) {
      const index = playback?.index ?? record.actions.length;
      result.battle = {
        mode:lesson?'tutorial':playback?'replay':alternate?'what if':onBattleChange?'voyage':'practice',
        seed:record.seed, turn:game.turn, phase:game.phase, actor:game.actor, active:game.active,
        rival:record.rival, hard:record.hard, decks:record.pair.map(describeDeck),
        players:game.players.map(p=>({life:p.life.length, handSize:p.hand.length, don:p.don,
          ready:p.ready, field:p.units.map(u=>({id:u.id,rested:u.rested,don:u.don}))})),
        index, version:record.version ?? 1,
        actions:record.actions.slice(Math.max(0,index-300),index).map(move=>Number.isInteger(move)?move:
          Object.fromEntries(Object.entries(move).filter(([key,v])=>
            ['type','kind','side','index','from','to','hand','count','cost','pick'].includes(key) &&
            (Number.isInteger(v) || (typeof v==='string' && /^[\w-]{1,32}$/.test(v))))))
      };
    } else if (root.querySelector('.intro')) result.decks = pair.map(describeDeck);
    return structuredClone(result);
  },
  privateNames() {
    return [...pair,...(record?.pair || []),...history.flatMap(r=>r.pair),...(saved?.pair||[])]
      .map(d=>d.workshopName).filter(Boolean);
  }
};
