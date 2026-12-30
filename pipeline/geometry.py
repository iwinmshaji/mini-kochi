import math
from bisect import bisect_right
from dataclasses import dataclass
from functools import cached_property
from itertools import accumulate, pairwise

EARTH_KM = 6371.0088
Point = tuple[float, float]


def haversine(a: Point, b: Point) -> float:
    lat1, lat2 = math.radians(a[1]), math.radians(b[1])
    dlat, dlon = lat2 - lat1, math.radians(b[0] - a[0])
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * EARTH_KM * math.asin(math.sqrt(h))


@dataclass(frozen=True)
class Projection:
    km: float
    offset_km: float


@dataclass(frozen=True)
class Polyline:
    points: tuple[Point, ...]

    def __post_init__(self):
        if len(self.points) < 2:
            raise ValueError("a line needs at least two points")

    @cached_property
    def chainage(self) -> tuple[float, ...]:
        return tuple(accumulate((haversine(a, b) for a, b in pairwise(self.points)), initial=0.0))

    @property
    def length(self) -> float:
        return self.chainage[-1]

    def project(self, p: Point) -> Projection:
        scale = math.cos(math.radians(p[1]))
        best = Projection(0.0, math.inf)
        for i, (a, b) in enumerate(pairwise(self.points)):
            ax, ay = (a[0] - p[0]) * scale, a[1] - p[1]
            dx, dy = (b[0] - a[0]) * scale, b[1] - a[1]
            norm = dx * dx + dy * dy
            t = min(1.0, max(0.0, -(ax * dx + ay * dy) / norm)) if norm else 0.0
            offset = math.radians(math.hypot(ax + t * dx, ay + t * dy)) * EARTH_KM
            if offset < best.offset_km:
                start, end = self.chainage[i], self.chainage[i + 1]
                best = Projection(start + t * (end - start), offset)
        return best

    def at(self, km: float) -> Point:
        km = min(self.length, max(0.0, km))
        i = min(bisect_right(self.chainage, km) - 1, len(self.points) - 2)
        span = self.chainage[i + 1] - self.chainage[i]
        t = (km - self.chainage[i]) / span if span else 0.0
        a, b = self.points[i], self.points[i + 1]
        return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
