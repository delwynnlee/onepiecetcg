#!/usr/bin/env python3
"""Build data/cards.json for Log Pose from a Punk Records checkout.

Punk Records (https://github.com/buhbbl/punk-records) is a JSON snapshot of the
official English card list, made with vegapull. Get it and rebuild:

    git clone --depth 1 https://github.com/buhbbl/punk-records /tmp/punk-records
    python3 tools/build_data.py /tmp/punk-records/english

The output groups every printing (alternate arts, reprints, promos) under its
card number, so the browser can show one tile per card or every print.
"""
import json
import re
import sys
import time
from collections import defaultdict
from pathlib import Path

RARITY = {
    'Leader': 'L', 'Common': 'C', 'Uncommon': 'UC', 'Rare': 'R', 'SuperRare': 'SR',
    'SecretRare': 'SEC', 'Special': 'SP', 'TreasureRare': 'TR', 'Promo': 'P',
}
COLOR = {'Red': 'R', 'Green': 'G', 'Blue': 'U', 'Purple': 'P', 'Black': 'B', 'Yellow': 'Y'}
CATEGORY = {'Leader': 'L', 'Character': 'C', 'Event': 'E', 'Stage': 'S'}
KIND = {
    'BOOSTER PACK': 'booster', 'EXTRA BOOSTER': 'extra', 'PREMIUM BOOSTER': 'premium',
    'STARTER DECK': 'starter', 'STARTER DECK EX': 'starter', 'ULTRA DECK': 'starter',
}


def pack_code(p):
    """OP-01 -> OP01, OP14-EB04 -> OP14, PRB-01 -> PRB01; the two catch-alls get short names."""
    label = (p.get('title_parts') or {}).get('label')
    if not label:
        return 'PROMO' if 'Promotion' in p['raw_title'] else 'OTHER'
    return re.sub(r'-EB\d+$', '', label).replace('-', '')


def text(v):
    v = (v or '').strip()
    return '' if v in ('-', '') else v


def main(src):
    src = Path(src)
    packs_raw = json.loads((src / 'packs.json').read_text())
    packs_raw = list(packs_raw.values()) if isinstance(packs_raw, dict) else packs_raw
    packs_raw.sort(key=lambda p: p['id'])
    packs, pack_ix = [], {}
    for p in packs_raw:
        tp = p.get('title_parts') or {}
        code = pack_code(p)
        kind = KIND.get(tp.get('prefix') or '', 'promo' if code in ('PROMO', 'OTHER') else 'other')
        pack_ix[p['id']] = len(packs)
        packs.append({'code': code, 'name': tp.get('title') or p['raw_title'], 'label': tp.get('label') or '', 'kind': kind})

    prints = []
    for f in sorted((src / 'data').glob('*.json')):
        prints += json.loads(f.read_text())

    seen, by_base = set(), defaultdict(list)
    for c in prints:
        if c['id'] in seen:  # the same print listed under two packs
            continue
        seen.add(c['id'])
        by_base[c['id'].split('_')[0]].append(c)

    def print_order(c):
        cid = c['id']
        if '_' not in cid:
            return (0, 0, '')
        tag = cid.split('_')[1]
        return (1, 0 if tag.startswith('p') else 1, tag.zfill(4))

    cards = []
    for base, group in by_base.items():
        group.sort(key=print_order)
        # Game text comes from the newest print, which carries any errata
        canon = max(group, key=lambda c: (c.get('block_number') or 0, pack_ix.get(c['pack_id'], 0)))
        leader = canon['category'] == 'Leader'
        card = {
            'id': base,
            'n': canon['name'],
            'k': CATEGORY[canon['category']],
            'col': ''.join(COLOR[x] for x in canon['colors'] if x in COLOR),
            'cost': None if leader else canon['cost'],
            'life': canon['cost'] if leader else None,
            'pow': canon['power'],
            'ctr': canon['counter'],
            'attr': [a for a in canon['attributes'] if a != 'Unknown'],
            'ty': canon['types'],
            'fx': text(canon['effect']),
            'tr': text(canon['trigger']),
            'p': [[c['id'], pack_ix.get(c['pack_id'], len(packs) - 1), RARITY.get(c['rarity'], 'P'), c.get('block_number')] for c in group],
        }
        cards.append({k: v for k, v in card.items() if v not in (None, '', [])})

    cards.sort(key=lambda c: c['id'])
    out = {
        'source': 'Punk Records (official English card list via vegapull)',
        'built': time.strftime('%Y-%m-%d'),
        'packs': packs,
        'cards': cards,
    }
    dest = Path(__file__).resolve().parent.parent / 'data' / 'cards.json'
    dest.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    n_prints = sum(len(c['p']) for c in cards)
    print(f'{len(cards)} cards, {n_prints} prints, {len(packs)} packs -> {dest} ({dest.stat().st_size // 1024} KB)')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
