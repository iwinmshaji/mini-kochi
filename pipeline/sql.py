from collections.abc import Iterable, Iterator
from hashlib import sha256
from itertools import batched

from .feed import Feed


def literal(v) -> str:
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, (tuple, list)):
        return f"array[{','.join(map(literal, v))}]"
    return "'" + str(v).replace("'", "''") + "'"


def insert(table: str, columns: str, rows: Iterable[tuple], size: int = 500) -> Iterator[str]:
    for chunk in batched(rows, size):
        yield f"insert into {table} ({columns}) values\n" + ",\n".join(f"({','.join(map(literal, r))})" for r in chunk) + ";"


def render(feed: Feed) -> str:
    body = "\n".join([
        *insert("stations", "id,place,name,name_ml,name_hi,lon,lat,km",
                ((s.id, i, s.name, s.ml, s.hi, s.lon, s.lat, s.km) for i, s in enumerate(feed.stations))),
        *insert("services", "id,days,starts_on,ends_on", ((s.id, s.days, s.starts_on, s.ends_on) for s in feed.services)),
        *insert("line_points", "place,lon,lat,km",
                ((i, x, y, round(k, 5)) for i, ((x, y), k) in enumerate(zip(feed.line.points, feed.line.chainage)))),
        *insert("trips", "id,service_id,direction", ((t.id, t.service, t.direction) for t in feed.trips)),
        *insert("stop_times", "trip_id,place,station_id,arrive,depart",
                ((t.id, i, c.station, c.arrive, c.depart) for t in feed.trips for i, c in enumerate(t.calls)), 2000),
    ])
    version = sha256(body.encode()).hexdigest()[:16]
    return "\n".join([
        "begin;",
        "truncate feed, stop_times, trips, line_points, services, stations;",
        body,
        f"insert into feed (version) values ('{version}');",
        "commit;",
        "analyze;",
        "",
    ])
