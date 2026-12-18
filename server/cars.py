"""Rules of vehicle ownership: registration, fuel, wear, repairs, insurance, garages, selling to a dealer or another player.

The numbers come from data/life.json ("cars"). Driving itself happens on the player's device; the server limits how
much a report can change (distance per second, damage only upwards) and does all the calculations with money.
"""
import math, re, secrets, time
from life import LIFE, action, cash_out, kind_of, num, s


DENTS = re.compile(r'[A-Za-z0-9_-]{0,80}')


def C():
    return LIFE['cars']


def type_of(car):
    return s.CAR_TYPES.get(car['model'], 'sedan')


def tank(car):
    return C()['tank'][type_of(car)]


def price_of(car):
    return s.CARS.get(car['model'], 0)


def fill_in(car, owner, paid=None):
    """Adds what older saves do not have yet: plate, registration, fuel, distance."""
    car.setdefault('opt', {})
    car['opt'].setdefault('plate', str(secrets.randbelow(900000) + 100000))
    car.setdefault('fuel', round(tank(car) * 0.6, 1))
    car.setdefault('odo', 0)
    car.setdefault('damage', 0)
    car.setdefault('reg', 'QA-%06d' % secrets.randbelow(1000000))
    car.setdefault('since', int(time.time()))
    car.setdefault('paid', paid if paid is not None else 0 if car['id'] == 'car1' else price_of(car))
    car.setdefault('owners', [owner])
    car.setdefault('log', [])
    return car


def my_car(p, cid):
    car = next((c for c in p.st['vehicles'] if c['id'] == cid), None)
    s.need(car, 'This is not your car')
    return fill_in(car, p.name)


def note(car, text, amount=0):
    car['log'] = ([[int(time.time()), text, amount]] + car.get('log', []))[:12]


def insured(car):
    i = car.get('ins')
    return C()['ins'][i['p']] if i and i['u'] > time.time() and i['p'] in C()['ins'] else None


def ins_price(car, plan):
    q = C()['ins'][plan]
    return max(q['min'], round(price_of(car) * q['rate']))


def repair_price(car):
    """(full price, what the owner pays)"""
    full = max(C()['repairMin'], round(price_of(car) * C()['repair'] * car['damage'] / 100))
    i = insured(car)
    return full, full if not i else min(full, i['excess']) if i['share'] == 1 else round(full * (1 - i['share']))


def value(car):
    """What a dealer pays: less for every kilometre and every dent, a little back for customising."""
    k = C()
    if car['id'] == 'car1' and len(car.get('owners', [])) < 2:
        base = price_of(car) * k['starter']
    else:
        base = price_of(car) * k['resale']
    base *= 1 - min(k['wearMax'], car['odo'] / k['wearKm'] * k['wearMax'])
    return int(base * (1 - car['damage'] / 100 * k['dmgMax']) + car.get('mods', 0) * k['modBack'])


def near(p, kinds, d):
    x, z = p.eff()
    return any(q['type'] in kinds and s.dist(x, z, q['x'], q['z']) < d for q in s.POIS.values())


def inside(p, kinds):
    return p.inside and s.POIS.get(p.inside, {}).get('type') in kinds


def new_car(p, model, colour, paid):
    car = fill_in({'id': 'c' + secrets.token_hex(4), 'model': model, 'color': colour, 'damage': 0}, p.name, paid)
    car['fuel'] = tank(car)
    note(car, 'Bought new from the dealer', -paid)
    p.st['vehicles'].append(car)
    return car


@action
def cuse(p, st, m, out):
    """The car was driven: distance uses fuel and adds wear; dents only grow."""
    car = my_car(p, m.get('car'))
    t = time.time()
    km = min(num(m.get('km', 0), 0, 1000), max(0, t - p.drove) * 0.11 + 0.05)
    p.drove = t
    car['odo'] = round(car['odo'] + km, 2)
    if not s.admin.power(p, 'car'):
        car['fuel'] = round(max(0, car['fuel'] - km * C()['use'][type_of(car)]), 2)
        car['damage'] = round(max(car['damage'], num(m.get('dmg', 0), 0, 100)), 1)
        d = m.get('dents')
        if isinstance(d, str) and DENTS.fullmatch(d) and len(d) % 5 == 0 and len(d) >= len(car.get('dents', '')):
            car['dents'] = d  # where the car is dented: 5 letters for each dent, only more or deeper until a repair
    car.pop('at', None)


@action
def cfuel(p, st, m, out):
    car = my_car(p, m.get('car'))
    s.need(near(p, ('fuel', 'petrol'), 60), 'Drive to a Sidra Fuel station')
    litres = min(num(m.get('l', 999), 0.1, 999), tank(car) - car['fuel'])
    s.need(litres > 0.05, 'The tank is full')
    price = math.ceil(litres * C()['litre'])
    cash_out(st, price, 'Fuel %.0f L' % litres)
    car['fuel'] = round(car['fuel'] + litres, 2)
    out['amt'] = price


@action
def chelp(p, st, m, out):
    """Roadside help: emergency fuel, or a quick repair that gets the car going again."""
    car = my_car(p, m.get('car'))
    i = insured(car)
    if m.get('what') == 'fuel':
        s.need(car['fuel'] < C()['can'], 'There is still fuel in the tank')
        price = 0 if i and i['share'] == 1 else C()['canPrice']
        if price:
            cash_out(st, price, 'Emergency fuel')
        car['fuel'] = C()['can']
    else:
        s.need(car['damage'] > 30, 'The car drives fine. Visit a workshop for small dents')
        price = 0 if i else C()['road']
        if price:
            cash_out(st, price, 'Roadside assistance')
        car['damage'] = 30
        note(car, 'Roadside repair', -price)
    out['amt'] = price


@action
def crepair(p, st, m, out):
    car = my_car(p, m.get('car'))
    s.need(inside(p, ('workshop', 'petrol', 'dealer')) or near(p, ('workshop',), 60), 'Visit a workshop')
    s.need(car['damage'] >= 1 or car.get('dents'), 'This car does not need repairs')
    full, pay = repair_price(car)
    cash_out(st, pay, 'Car repair')
    car['damage'] = 0
    car.pop('dents', None)
    note(car, 'Repaired' + (' (insurance paid QAR %d)' % (full - pay) if full > pay else ''), -pay)
    out['amt'] = pay


@action
def cins(p, st, m, out):
    car, plan = my_car(p, m.get('car')), m.get('plan')
    s.need(plan in C()['ins'], 'unknown insurance')
    old = car.get('ins') or {}
    price = ins_price(car, plan)
    start = old['u'] if old.get('p') == plan and old.get('u', 0) > time.time() else time.time()
    s.need(start < time.time() + 30 * 86400, 'Already insured for a long time')
    cash_out(st, price, 'Car insurance')
    car['ins'] = {'p': plan, 'u': int(start + C()['insDays'] * 86400)}
    note(car, C()['ins'][plan]['n'], -price)
    out['amt'] = price


def let_go(st, car):
    st['vehicles'].remove(car)
    if st.get('activeCar') == car['id']:
        st['activeCar'] = st['vehicles'][0]['id'] if st['vehicles'] else None


@action
def csell(p, st, m, out):
    car = my_car(p, m.get('car'))
    s.need(inside(p, ('dealer',)), 'Visit a car dealer to sell your car')
    amt = value(car)
    let_go(st, car)
    st['bank'] += amt
    st['stats']['carsSold'] = st['stats'].get('carsSold', 0) + 1
    s.tx(st, amt, 'Sold car: ' + car['model'])
    out['amt'] = amt


@action
def coffer(p, st, m, out):
    """Offer a car to another player of the session."""
    car = my_car(p, m.get('car'))
    o = p.room.players.get(m.get('to')) if p.room else None
    s.need(o and o is not p, 'This player is not in your session')
    v = value(car)
    price = s.as_int(m.get('price'), 1, 10 ** 8)
    lo, hi = C()['offer']
    s.need(lo * v <= price <= hi * v, 'The price must be between QAR %s and QAR %s' % (format(math.ceil(lo * v), ','), format(int(hi * v), ',')))
    o.car_offers[(p.uid, car['id'])] = (price, time.time(), v)
    o.ws.send({'t': 'ev', 'kind': 'carOffer', 'from': p.uid, 'name': p.name, 'price': price, 'value': v,
               'car': {k: car.get(k) for k in ('id', 'model', 'color', 'opt', 'odo', 'damage', 'fuel', 'tuned', 'owners')}})


@action
def cbuy(p, st, m, out):
    """Accept the offer of another player: money and papers change hands in one step."""
    key = (m.get('from'), m.get('car'))
    price, t, v = p.car_offers.get(key, (0, 0, 0))
    o = p.room.players.get(key[0]) if p.room else None
    s.need(o and time.time() - t < 300, 'The offer expired')
    car = next((c for c in o.st['vehicles'] if c['id'] == key[1]), None)
    s.need(car, 'This car was sold already')
    s.need(value(car) >= v * 0.97, 'The car has changed since the offer. Ask for a new one')
    s.need(not (o.veh and car['opt'].get('plate') and str(car['opt']['plate']) in str(o.veh[8] if len(o.veh) > 8 else '')), 'The owner is still driving it')
    s.need(len(st['vehicles']) < C()['maxCars'], 'You own too many cars')
    cash_out(st, price, 'Car from ' + o.name)
    p.car_offers.pop(key, None)
    fill_in(car, o.name)
    let_go(o.st, car)
    o.st['bank'] += price
    o.st['stats']['carsSold'] = o.st['stats'].get('carsSold', 0) + 1
    s.tx(o.st, price, 'Car sold to ' + p.name)
    car.update({'id': 'c' + secrets.token_hex(4), 'since': int(time.time()), 'paid': price, 'owners': (car.get('owners', [o.name]) + [p.name])[-6:]})
    car.pop('ins', None)
    car.pop('at', None)
    note(car, 'Sold by %s to %s' % (o.name, p.name), -price)
    st['vehicles'].append(car)
    out['id'] = car['id']
    o.dirty = True
    o.push()
    o.ws.send({'t': 'ev', 'kind': 'carSold', 'from': p.uid, 'name': p.name, 'price': price, 'car': key[1], 'model': car['model']})


def stored(st, pid):
    return [c for c in st['vehicles'] if c.get('at') == pid]


@action
def cstore(p, st, m, out):
    """Park a car in the garage of one of your homes."""
    car, pid = my_car(p, m.get('car')), m.get('prop')
    s.need(pid in st['properties'] and pid in s.POIS, 'This is not your home')
    if car.get('at') == pid:
        return
    x, z = p.eff()
    s.need(s.dist(x, z, s.POIS[pid]['x'], s.POIS[pid]['z']) < 70, 'Drive to your home first')
    s.need(len(stored(st, pid)) < kind_of(pid)['garage'], 'This garage is full')
    car['at'] = pid


@action
def ctake(p, st, m, out):
    """Take a car out of a garage, or have it delivered by a valet."""
    car = my_car(p, m.get('car'))
    pid = car.get('at')
    x, z = p.eff()
    home = pid in s.POIS and s.dist(x, z, s.POIS[pid]['x'], s.POIS[pid]['z']) < 70
    price = 0 if home or m.get('free') else C()['valet']
    if price:
        cash_out(st, price, 'Valet delivery')
    car.pop('at', None)
    st['activeCar'] = car['id']
    out['amt'] = price


def tune_price(st, car, what, val):
    """Extra rules for paint finishes."""
    f = C()['finish']
    s.need(val in f and val != car['opt'].get('finish', 'gloss'), 'bad option')
    return f[val]


def garage_cars(st, pid):
    """What guests may see in somebody's garage."""
    return [{k: c.get(k) for k in ('id', 'model', 'color', 'opt', 'dents')} for c in stored(st, pid)]
