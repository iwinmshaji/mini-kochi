import csv
import re
from collections import Counter, defaultdict
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import date, datetime
from itertools import pairwise
from pathlib import Path

from .geometry import Polyline

WEEK = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
CLOCK = re.compile(r"^(\d{1,2}):([0-5]\d):([0-5]\d)$")
REQUIRED = {
    "stops": {"stop_id", "stop_name", "stop_lat", "stop_lon"},
    "calendar": {"service_id", "start_date", "end_date", *WEEK},
    "trips": {"trip_id", "service_id", "direction_id", "shape_id"},
    "stop_times": {"trip_id", "stop_sequence", "stop_id", "arrival_time", "departure_time"},
    "shapes": {"shape_id", "shape_pt_sequence", "shape_pt_lat", "shape_pt_lon"},
}
SIGNS = {("PDPM", "ml"): ("പത്തടിപ്പോലം", "പത്തടിപ്പാലം")}
WARN_KM, FAIL_KM = 0.08, 0.25


class FeedError(Exception):
    def __init__(self, problems: list[str]):
        super().__init__(f"{len(problems)} problems in the timetable")
        self.problems = problems


@dataclass(frozen=True, slots=True)
class Station:
    id: str
    name: str
    ml: str
    hi: str
    lon: float
    lat: float
    km: float


@dataclass(frozen=True, slots=True)
class Service:
    id: str
    days: tuple[bool, ...]
    starts_on: date
    ends_on: date


@dataclass(frozen=True, slots=True)
class Call:
    station: str
    arrive: int
    depart: int


@dataclass(frozen=True, slots=True)
class Trip:
    id: str
    service: str
    direction: int
    calls: tuple[Call, ...]


@dataclass
class Feed:
    line: Polyline
    stations: list[Station]
    services: list[Service]
    trips: list[Trip]
    notes: list[str] = field(default_factory=list)

    def report(self) -> Iterator[str]:
        first, last = self.stations[0], self.stations[-1]
        yield f"stations  {len(self.stations)}  {first.name} to {last.name}"
        yield f"line      {self.line.length:.2f} km, {len(self.line.points)} points"
        for s in self.services:
            trips = [t for t in self.trips if t.service == s.id]
            events = sorted([(t.calls[0].arrive, 1) for t in trips] + [(t.calls[-1].depart + 1, -1) for t in trips])
            now = peak = 0
            for _, step in events:
                now += step
                peak = max(peak, now)
            days = " ".join(d[:3] for d, on in zip(WEEK, s.days) if on)
            yield f"service   {s.id}  {days}  valid {s.starts_on} to {s.ends_on}"
            yield (f"          {len(trips)} trips, first {clock(min(t.calls[0].depart for t in trips))}, "
                   f"last arrival {clock(max(t.calls[-1].arrive for t in trips))}, most at once {peak}")
            for (a, b, n), c in Counter((t.calls[0].station, t.calls[-1].station, len(t.calls)) for t in trips).most_common():
                yield f"          {c:4} x {a} to {b}, {n} stops"
        for n in self.notes:
            yield f"note      {n}"


def clock(s: int) -> str:
    return f"{s // 3600:02}:{s // 60 % 60:02}:{s % 60:02}"


def seconds(text: str) -> int:
    m = CLOCK.match(text)
    if not m:
        raise ValueError(f"bad time {text!r}")
    h, mi, s = map(int, m.groups())
    return h * 3600 + mi * 60 + s


def read(folder: Path, name: str) -> list[dict[str, str]]:
    path = folder / f"{name}.txt"
    if not path.exists():
        raise FeedError([f"{name}.txt is missing"])
    with path.open(encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        missing = REQUIRED.get(name, set()) - set(reader.fieldnames or ())
        if missing:
            raise FeedError([f"{name}.txt has no column {c}" for c in sorted(missing)])
        return [{k: (v or "").strip() for k, v in row.items() if k} for row in reader]


def load(folder: Path) -> Feed:
    problems: list[str] = []
    notes: list[str] = []
    stops = {r["stop_id"]: r for r in read(folder, "stops")}
    names: dict[str, dict[str, str]] = defaultdict(dict)
    if (folder / "translations.txt").exists():
        for r in read(folder, "translations"):
            if r.get("table_name") == "stops":
                wrong, right = SIGNS.get((r["record_id"], r["language"]), (None, None))
                fixed = right is not None and r["translation"] == wrong
                names[r["record_id"]][r["language"]] = right if fixed else r["translation"]
                if fixed:
                    notes.append(f"{stops[r['record_id']]['stop_name']} {r['language']} name corrected to match the station sign")

    shapes: dict[str, list] = defaultdict(list)
    for r in read(folder, "shapes"):
        shapes[r["shape_id"]].append((int(r["shape_pt_sequence"]), (float(r["shape_pt_lon"]), float(r["shape_pt_lat"]))))
    lines = {k: Polyline(tuple(p for _, p in sorted(v))) for k, v in shapes.items()}

    raw_trips = read(folder, "trips")
    outward = Counter(r["shape_id"] for r in raw_trips if r["direction_id"] == "0" and r["shape_id"] in lines)
    if not outward:
        raise FeedError(["no trip in direction 0 has a route line"])
    line = lines[outward.most_common(1)[0][0]]

    stations = []
    for sid, r in stops.items():
        spot = line.project((float(r["stop_lon"]), float(r["stop_lat"])))
        if spot.offset_km > FAIL_KM:
            problems.append(f"{r['stop_name']} is {spot.offset_km * 1000:.0f} m away from the line")
        elif spot.offset_km > WARN_KM:
            notes.append(f"{r['stop_name']} is {spot.offset_km * 1000:.0f} m away from the line")
        for lang in ("ml", "hi"):
            if names and lang not in names[sid]:
                notes.append(f"{r['stop_name']} has no {lang} name")
        stations.append(Station(sid, r["stop_name"], names[sid].get("ml", ""), names[sid].get("hi", ""),
                                float(r["stop_lon"]), float(r["stop_lat"]), round(spot.km, 5)))
    stations.sort(key=lambda s: s.km)
    km = {s.id: s.km for s in stations}

    day = lambda text: datetime.strptime(text, "%Y%m%d").date()
    services = [Service(r["service_id"], tuple(r[d] == "1" for d in WEEK), day(r["start_date"]), day(r["end_date"]))
                for r in read(folder, "calendar")]
    for i, d in enumerate(WEEK):
        running = [s.id for s in services if s.days[i]]
        if len(running) != 1:
            problems.append(f"{d} has {len(running)} service patterns, expected 1")

    rows: dict[str, list] = defaultdict(list)
    for r in read(folder, "stop_times"):
        rows[r["trip_id"]].append(r)
    known = {s.id for s in services}
    trips = []
    for r in raw_trips:
        tid = r["trip_id"]
        if r["shape_id"] not in lines:
            problems.append(f"{tid} has no route line")
        if r["service_id"] not in known:
            problems.append(f"{tid} has unknown service {r['service_id']}")
        calls = []
        for c in sorted(rows.pop(tid, []), key=lambda c: int(c["stop_sequence"])):
            if c["stop_id"] not in stops:
                problems.append(f"{tid} calls at unknown station {c['stop_id']}")
                continue
            try:
                calls.append(Call(c["stop_id"], seconds(c["arrival_time"]), seconds(c["departure_time"])))
            except ValueError as e:
                problems.append(f"{tid} at {c['stop_id']}: {e}")
        if len(calls) < 2:
            problems.append(f"{tid} has fewer than 2 stops")
            continue
        problems += [f"{tid} leaves {c.station} before it arrives" for c in calls if c.depart < c.arrive]
        problems += [f"{tid} time goes backwards at {b.station}" for a, b in pairwise(calls) if b.arrive <= a.depart]
        steps = {(km[b.station] > km[a.station]) - (km[b.station] < km[a.station]) for a, b in pairwise(calls)}
        if len(steps) != 1 or 0 in steps:
            problems.append(f"{tid} changes direction on the way")
        trips.append(Trip(tid, r["service_id"], int(r["direction_id"]), tuple(calls)))
    problems += [f"stop times exist for unknown trip {t}" for t in rows]
    if problems:
        raise FeedError(problems)
    trips.sort(key=lambda t: (t.service, t.calls[0].depart, t.id))
    return Feed(line, stations, services, trips, notes)
