import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decks, poolFor, validateDeck } from '../arena/decks.mjs';
import { blankBook, readBook, openVoyage, decide, noteBattle, retire } from '../arena/logbook.mjs';
import { trial, trialView, puzzles } from '../arena/trials.mjs';
import { routes, offers } from '../arena/voyage.mjs';
import { home, draft, chart, logbook, port, report } from '../arena/navigation.mjs';

const cards = Object.fromEntries(JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url))).cards.map(c=>[c.id,c]));

test('every practice card has a legal full deck and a usable trial, including its target choices', () => {
  const ids = new Set(decks.flatMap(d=>[d.leader,...poolFor(d.leader,cards)]));
  for (const id of ids) {
    const session = trial(cards,0,id);
    validateDeck(session.deck,cards);
    assert.ok(session.deck.leader === id || session.deck.cards.some(row=>row[1]===id));
    assert.ok(session.moves.length,id);
    for (const path of [[],...session.moves.map((_,i)=>[i])]) {
      const next=trial(cards,0,id,path);
      const text=trialView(cards,next,{id,index:0,path});
      assert.doesNotMatch(text,/undefined|NaN/,id);
    }
  }
  assert.equal(trial(cards,0,'not-a-card'),null);
});

test('the three puzzles have genuine wins and losses and can be rewound deterministically', () => {
  const solutions = [
    [['attach',1],['attack',0,1],['effect',2,undefined,2],['attack',0,2]],
    [['pass'],['counter'],['block']],
    [['attach',1],['attack',0,1],['effect',1],['attack',0,0],['leader'],['attack',0,0]],
  ];
  for (let i=0;i<puzzles.length;i++) {
    const start=trial(cards,i), path=[];
    const bad = i===1 ? ['block','pass','pass'] : ['end'];
    for (const name of bad) {
      const {moves,success}=trial(cards,i,null,path);
      if (success!=null) break;
      path.push(moves.findIndex(m=>m.type===name));
    }
    assert.equal(trial(cards,i,null,path).success,false);
    path.length=0;
    assert.deepEqual(start,trial(cards,i,null,path));
    for (const [type,to,from,count] of solutions[i]) {
      const {moves} = trial(cards,i,null,path);
      const n=moves.findIndex(m=>m.type===type && (to==null||m.to===to) && (from==null||m.from===from) && (count==null||m.count===count));
      assert.notEqual(n,-1,'missing '+type+' in challenge '+i);
      path.push(n);
    }
    assert.equal(trial(cards,i,null,path).success,true,i+' should win');
  }
});

test('a captain can finish a full voyage and take a loss while keeping a daily draft separate', () => {
  let b = blankBook();
  const daily = openVoyage(b,true);
  decide(b,{type:'leader',index:1},cards);
  const copy = structuredClone(b.daily);
  for (const finish of ['won','lost']) {
    openVoyage(b,false,123);
    decide(b,{type:'leader',index:2},cards);
    for(let i=0;i<10;i++) {
      assert.match(draft(b.free,cards),/Take pack 3/);
      decide(b,{type:'pick',index:1},cards);
    }
    for (let i=0;b.free;i++) {
      assert.ok(i<6);
      assert.match(chart(b.free,cards),/data-exp="sail"/);
      const encounter=routes(b.free,cards)[0];
      decide(b,{type:'sail',index:0},cards);
      b = readBook(JSON.stringify(b),cards);
      const r=b.free.record;
      assert.equal(r.seed,encounter.seed);
      const winner = finish === 'won' ? 0 : 1;
      const game={phase:'over',winner,players:[{}, {units:[{id:r.pair[1].leader}],trash:[]}]};
      Object.assign(r,{winner,time:1000+i,turn:10});
      noteBattle(b,r,game,cards);
      const count=b.wins;
      noteBattle(b,r,game,cards);
      assert.equal(b.wins,count);
      if(b.free?.phase==='port') {
        assert.match(port(b.free,cards),/Keep crew/);
        decide(b,{type:'skip'},cards);
      }
    }
    assert.equal(b.reports[0].result,finish);
    assert.match(report(b,cards,0),/What if/);
    assert.deepEqual(b.daily,copy);
  }
  assert.equal(b.wins,6);
  assert.equal(b.clears,1);
  assert.equal(b.bosses,3);
  assert.equal(b.best,6);
  assert.match(logbook(b,cards),/Leader mastery/);
  assert.match(home(b,b.daily,cards,true),/Resume draft/);
  assert.equal(openVoyage(b,true).seed,daily.seed);
  retire(b,'retired');
  assert.equal(b.daily,null);
});

test('attack pairs survive reloading, count once and never bridge turns or opponents', () => {
  let b = blankBook();
  openVoyage(b,false,123);
  decide(b,{type:'leader',index:0},cards);
  for(let i=0;i<10;i++) decide(b,{type:'pick',index:0},cards);
  decide(b,{type:'sail',index:0},cards);
  const units = [b.free.leader,...b.free.deck.cards.slice(0,2).map(row=>row[1])].map(id=>({id}));
  function hit(turn,from,active,phase='main') {
    const r=b.free.record;
    r.actions.push({type:'attack',from});
    const before={turn,active,players:[{units},{units,trash:[]}]};
    noteBattle(b,r,{...before,phase,winner:1,attackEffect:from===1?'effect':null},cards,before);
  }
  hit(3,0,0);
  b=readBook(JSON.stringify(b),cards);
  hit(3,1,0);
  hit(4,1,1);
  hit(5,2,0,'over');
  assert.deepEqual(b.pairs,{[units[0].id+'|'+units[1].id]:1});
  assert.deepEqual(b.combos,{[units[1].id]:1});
  assert.match(logbook(b,cards),/Favorite attack pairs/);
});

test('each draft gallery exposes its own five cards in offer order without changing the picks', () => {
  const b = blankBook();
  openVoyage(b,false,24);
  decide(b,{type:'leader',index:0},cards);
  for (let i=0;i<10;i++) {
    const before = structuredClone(b.free);
    const html = draft(b.free,cards);
    const packs = html.split('<article').slice(1);
    const ids = packs.map(pack => Array.from(pack.matchAll(/data-exp="info" data-id="([^"]+)" aria-label="Inspect /g), m=>m[1]));
    assert.deepEqual(ids,offers(b.free,cards).map(o=>o.ids));
    assert.deepEqual(b.free,before);
    decide(b,{type:'pick',index:i%3},cards);
  }
});
