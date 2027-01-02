#!/usr/bin/env python3
"""Tilldela kommun, län och ort till varje bana.

Kommun och län kommer från Nominatim-svar cachade utanför repot, normaliserade
mot SCB:s 290 kommuner. Ort kommer från SCB tätort 2025 när banan ligger i en
tätort med ett enskilt ortnamn i samma kommun. Skriptet hittar inte på banor.
"""
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
CACHE = os.environ.get('NOMINATIM_CACHE', '/tmp/geo/nominatim-cache.json')
TATORT = os.environ.get('TATORT_GEOJSON', '/tmp/geo/tatorter2025.json')


def load_places():
    src = open(os.path.join(ROOT, 'places.js'), encoding='utf-8').read()
    return json.loads(src[src.index('['):src.rindex(']') + 1])


def kommun_index():
    data = json.load(open(os.path.join(ROOT, 'data', 'kommuner.json'), encoding='utf-8'))
    by_name = {row['namn']: row for row in data['kommuner']}
    by_kod = {row['kod']: row for row in data['kommuner']}
    return by_name, by_kod


def normalize_kommun(raw, by_name):
    text = (raw or '').strip()
    aliases = {
        'Göteborgs Stad': 'Göteborg',
        'Göteborgs': 'Göteborg',
        'Stockholms': 'Stockholm',
        'Falu': 'Falun',
    }
    if text in aliases:
        return aliases[text]
    lowered = text.lower()
    for suffix in (' kommun', ' stad'):
        if lowered.endswith(suffix):
            text = text[: -len(suffix)].strip()
            break
    if text in aliases:
        return aliases[text]
    if text in by_name:
        return text
    if text.endswith('s') and text[:-1] in by_name:
        return text[:-1]
    return ''


def rings_of(geom):
    if geom['type'] == 'Polygon':
        return [geom['coordinates']]
    if geom['type'] == 'MultiPolygon':
        return geom['coordinates']
    raise ValueError(geom['type'])


def pip_ring(x, y, ring):
    inside = False
    j = len(ring) - 1
    for i, point in enumerate(ring):
        xi, yi = point[0], point[1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-15) + xi):
            inside = not inside
        j = i
    return inside


def pip_poly(x, y, poly):
    if not pip_ring(x, y, poly[0]):
        return False
    for hole in poly[1:]:
        if pip_ring(x, y, hole):
            return False
    return True


def load_tatorter():
    from pyproj import Transformer
    data = json.load(open(TATORT, encoding='utf-8'))
    transformer = Transformer.from_crs('EPSG:4326', 'EPSG:3006', always_xy=True)
    items = []
    for feat in data['features']:
        polys = rings_of(feat['geometry'])
        xs, ys = [], []
        for poly in polys:
            for x, y in poly[0]:
                xs.append(x)
                ys.append(y)
        kod = feat['properties']['kod']
        items.append({
            'namn': feat['properties']['officielltnamn'],
            'kod': kod,
            'kommunKod': kod[:4],
            'bbox': (min(xs), min(ys), max(xs), max(ys)),
            'polys': polys,
        })
    return transformer, items


def find_tatort(lat, lng, transformer, items):
    x, y = transformer.transform(lng, lat)
    hits = []
    for item in items:
        bb = item['bbox']
        if x < bb[0] or x > bb[2] or y < bb[1] or y > bb[3]:
            continue
        if any(pip_poly(x, y, poly) for poly in item['polys']):
            hits.append(item)
    return hits


def compound(name):
    return (' och ' in name) or (', ' in name)


def main():
    if not os.path.exists(CACHE):
        sys.exit('Saknar Nominatim-cache: ' + CACHE)
    if not os.path.exists(TATORT):
        sys.exit('Saknar tätortsfil: ' + TATORT)
    places = load_places()
    cache = json.load(open(CACHE, encoding='utf-8'))
    by_name, by_kod = kommun_index()
    transformer, tatorter = load_tatorter()
    # Preserve checked DeSO 2025 assignments if an older reverse lookup disagrees.
    deso = {
        'danderyd/osm-1208446155': '0163', 'sollentuna/osm-174581234': '0163',
        'sollentuna/osm-9609128794': '0163', 'sollentuna/tegelhagens-gronomrade-boulebana': '0163',
        'salem/osm-1535773974': '0125', 'salem/osm-397935526': '0125',
    }
    geo = {}
    problems = []
    changed_city = []
    for place in places:
        slug = place[14]
        if place[1] is None or place[2] is None:
            meta = by_name[place[5]]
            geo[slug] = {'kommun': place[5], 'kommunKod': meta['kod'], 'lan': meta['lan'],
                         'ort': '', 'tatortKod': ''}
            continue
        row = cache.get(slug) or {}
        if slug in deso:
            row = {'ok': True, 'municipality': by_kod[deso[slug]]['namn']}
        if not row.get('ok'):
            problems.append(slug + ' saknar geokodning')
            continue
        kommun = normalize_kommun(row.get('municipality'), by_name)
        if not kommun:
            kommun = normalize_kommun(row.get('town'), by_name)
        if not kommun:
            previous = str(place[5] or '').strip()
            county = (row.get('county') or '').strip()
            if previous in by_name and (not county or by_name[previous]['lan'] == county):
                kommun = previous
        if not kommun:
            problems.append(slug + ' okänd kommun: ' + str(row.get('municipality') or row.get('town')))
            continue
        meta = by_name[kommun]
        lan = meta['lan']
        county = (row.get('county') or '').strip()
        if county and county != lan:
            problems.append(slug + ' län skiljer sig: ' + county + ' / ' + lan)
        hits = find_tatort(place[1], place[2], transformer, tatorter)
        ort = ''
        tatort_kod = ''
        if len(hits) == 1:
            hit = hits[0]
            tatort_kod = hit['kod']
            tatort_kommun = by_kod.get(hit['kommunKod'])
            if tatort_kommun and tatort_kommun['namn'] == kommun and not compound(hit['namn']):
                ort = hit['namn']
        elif len(hits) > 1:
            problems.append(slug + ' ligger i flera tätorter')
        previous = str(place[5] or '').strip()
        if previous and previous != kommun:
            changed_city.append({'slug': slug, 'fran': previous, 'till': kommun, 'ort': ort})
        geo[slug] = {
            'kommun': kommun,
            'lan': lan,
            'kommunKod': meta['kod'],
            'ort': ort,
            'tatortKod': tatort_kod,
        }
        place[5] = kommun

    if problems:
        print('PROBLEM', len(problems))
        for item in problems[:40]:
            print(' ', item)
        sys.exit(1)

    out = os.path.join(ROOT, 'data', 'platser-geo.json')
    json.dump(geo, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=2, sort_keys=True)
    places_path = os.path.join(ROOT, 'places.js')
    with open(places_path, 'w', encoding='utf-8') as fh:
        fh.write('window.PLACES=')
        json.dump(places, fh, ensure_ascii=False, separators=(',', ':'))
        fh.write('\n')

    kommuner = sorted({row['kommun'] for row in geo.values()})
    orter = sorted({(row['ort'], row['kommun']) for row in geo.values() if row['ort']})
    lan = sorted({row['lan'] for row in geo.values()})
    report = {
        'banor': len(places),
        'kommuner': len(kommuner),
        'orter_med_eget_namn': len(orter),
        'lan': len(lan),
        'utan_tatort': sum(1 for row in geo.values() if not row['tatortKod']),
        'utan_ort': sum(1 for row in geo.values() if not row['ort']),
        'andrad_kommunetikett': changed_city,
        'saknade_adress': sum(1 for place in places if not str(place[3] or '').strip()),
        'saknade_koordinater': 0,
    }
    json.dump(report, open('/tmp/geo/assign-report.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print('Skrev', out)
    print('kommuner', len(kommuner), 'orter', len(orter), 'lan', len(lan), 'etikettändringar', len(changed_city))


if __name__ == '__main__':
    main()
