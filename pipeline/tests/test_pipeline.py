import csv
import shutil
from pathlib import Path

import pytest

from pipeline import FeedError, Polyline, load, render
from pipeline.__main__ import main
from pipeline.feed import seconds

RAW = Path(__file__).parents[2] / "data" / "raw" / "gtfs"


@pytest.fixture(scope="module")
def feed():
    return load(RAW)


@pytest.fixture
def copy(tmp_path):
    shutil.copytree(RAW, tmp_path / "gtfs")
    return tmp_path / "gtfs"


def change(folder, name, edit):
    path = folder / f"{name}.txt"
    with path.open(encoding="utf-8-sig", newline="") as fh:
        rows = list(csv.DictReader(fh))
    rows = edit(rows) or rows
    with path.open("w", encoding="utf-8", newline="") as fh:
        w = csv.DictWriter(fh, rows[0].keys())
        w.writeheader()
        w.writerows(rows)


def test_line_has_25_stations_in_order(feed):
    assert len(feed.stations) == 25
    assert (feed.stations[0].name, feed.stations[-1].name) == ("Aluva", "Tripunithura")
    kms = [s.km for s in feed.stations]
    assert kms == sorted(kms)
    assert all(s.ml and s.hi for s in feed.stations)
    assert next(s.ml for s in feed.stations if s.id == "PDPM") == "പത്തടിപ്പാലം"


def test_every_source_row_is_kept(feed):
    with (RAW / "stop_times.txt").open(encoding="utf-8-sig") as fh:
        raw = {(r["trip_id"], r["stop_id"]): (r["arrival_time"], r["departure_time"]) for r in csv.DictReader(fh)}
    got = {(t.id, c.station): (c.arrive, c.depart) for t in feed.trips for c in t.calls}
    assert got == {k: tuple(map(seconds, v)) for k, v in raw.items()}


def test_sunday_differs_from_other_days(feed):
    week = {s.id: s.days for s in feed.services}
    assert week == {"WK": (True,) * 6 + (False,), "WE": (False,) * 6 + (True,)}
    assert {s: sum(t.service == s for t in feed.trips) for s in week} == {"WK": 255, "WE": 195}


@pytest.mark.parametrize("text,value", [("00:00:00", 0), ("5:01:02", 18062), ("24:03:45", 86625)])
def test_clock_allows_times_after_midnight(text, value):
    assert seconds(text) == value


@pytest.mark.parametrize("text", ["", "12:60:00", "noon", "-1:00:00"])
def test_clock_rejects_nonsense(text):
    with pytest.raises(ValueError):
        seconds(text)


def test_projection_finds_the_nearest_place():
    line = Polyline(((76.0, 10.0), (76.0, 10.1), (76.1, 10.1)))
    spot = line.project((76.001, 10.05))
    assert spot.km == pytest.approx(line.length * 5.56 / (11.12 + 10.95), rel=0.01)
    assert spot.offset_km == pytest.approx(0.1095, rel=0.01)
    assert line.at(spot.km) == pytest.approx((76.0, 10.05))


def broken(folder, words):
    with pytest.raises(FeedError) as e:
        load(folder)
    assert any(words in p for p in e.value.problems), e.value.problems


def test_backwards_time_is_caught(copy):
    change(copy, "stop_times", lambda r: r[5].update(arrival_time="01:00:00"))
    broken(copy, "time goes backwards")


def test_unknown_station_is_caught(copy):
    change(copy, "stop_times", lambda r: r[5].update(stop_id="NOPE"))
    broken(copy, "unknown station")


def test_trip_without_line_is_caught(copy):
    change(copy, "trips", lambda r: r[3].update(shape_id="NOPE"))
    broken(copy, "no route line")


def test_station_far_from_line_is_caught(copy):
    change(copy, "stops", lambda r: r[3].update(stop_lon="76.9"))
    broken(copy, "away from the line")


def test_missing_file_is_caught(copy):
    (copy / "calendar.txt").unlink()
    broken(copy, "calendar.txt is missing")


def test_day_without_service_is_caught(copy):
    change(copy, "calendar", lambda r: r[1].update(sunday="0"))
    broken(copy, "sunday has 0 service patterns")


def test_bad_data_stops_and_writes_nothing(copy, tmp_path, capsys):
    change(copy, "stop_times", lambda r: r[5].update(stop_id="NOPE"))
    assert main([str(copy), str(tmp_path / "out.sql")]) == 1
    assert not (tmp_path / "out.sql").exists()
    assert "unknown station" in capsys.readouterr().err


def test_sql_is_the_same_every_time(feed):
    assert render(feed) == render(load(RAW))
