#!/usr/bin/env python3
"""Download every card image into img/cards/<id>.webp, for the site to serve itself.

The official card list site doesn't let other sites show its images, so the deploy
workflow fetches them here, shrinks them to WebP, and publishes them with the page.
Images already on disk are skipped, so reruns only fetch new cards.

    pip install pillow
    python3 tools/fetch_images.py            # every print
    python3 tools/fetch_images.py --limit 20 # a quick test
"""
import argparse
import io
import json
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = 'https://en.onepiece-cardgame.com/images/cardlist/card/{}.png'
HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    'Referer': 'https://en.onepiece-cardgame.com/cardlist/',
    'Accept': 'image/avif,image/webp,image/png,image/*;q=0.8,*/*;q=0.5',
}
WIDTH = 600


def fetch(pid, dest):
    last = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(SRC.format(pid), headers=HEADERS)
            with urllib.request.urlopen(req, timeout=30) as r:
                raw = r.read()
            im = Image.open(io.BytesIO(raw))
            im = im.convert('RGBA') if im.mode in ('P', 'LA') else im
            if im.width > WIDTH:
                im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
            tmp = dest.with_suffix('.tmp')
            im.save(tmp, 'WEBP', quality=80, method=5)
            tmp.replace(dest)
            return pid, None
        except urllib.error.HTTPError as e:
            last = f'HTTP {e.code}'
            if e.code == 404:
                break
        except Exception as e:  # network hiccups, truncated files
            last = f'{type(e).__name__}: {e}'
        time.sleep(1.5 * (attempt + 1))
    return pid, last


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--workers', type=int, default=8)
    args = ap.parse_args()
    data = json.loads((ROOT / 'data' / 'cards.json').read_text())
    ids = [p[0] for c in data['cards'] for p in c['p']]
    out = ROOT / 'img' / 'cards'
    out.mkdir(parents=True, exist_ok=True)
    todo = [i for i in ids if not (out / f'{i}.webp').exists()]
    if args.limit:
        todo = todo[:args.limit]
    print(f'{len(ids)} prints, {len(ids) - len(todo)} already here, fetching {len(todo)}', flush=True)
    failed = []
    done = 0
    with ThreadPoolExecutor(args.workers) as ex:
        for f in as_completed([ex.submit(fetch, i, out / f'{i}.webp') for i in todo]):
            pid, err = f.result()
            done += 1
            if err:
                failed.append((pid, err))
                if len(failed) <= 10:
                    print(f'  failed {pid}: {err}', flush=True)
            if done % 500 == 0:
                print(f'  {done}/{len(todo)}', flush=True)
    have = sum(1 for i in ids if (out / f'{i}.webp').exists())
    size = sum(p.stat().st_size for p in out.glob('*.webp')) / 1e6
    print(f'Done: {have}/{len(ids)} images on disk ({size:.0f} MB), {len(failed)} failed this run', flush=True)
    # Pages still deploys with some missing (the page shows a text card), but not with most of them gone
    if todo and len(failed) > len(todo) / 2:
        sys.exit('Most downloads failed; is the image site refusing these requests?')


if __name__ == '__main__':
    main()
