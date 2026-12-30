import argparse
import sys
from pathlib import Path

from .feed import FeedError, load
from .sql import render


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="pipeline")
    p.add_argument("source", type=Path)
    p.add_argument("target", type=Path)
    a = p.parse_args(argv)
    try:
        feed = load(a.source)
    except FeedError as e:
        print(e, file=sys.stderr)
        for x in e.problems[:40]:
            print(" -", x, file=sys.stderr)
        return 1
    print("\n".join(feed.report()))
    a.target.write_text(render(feed), encoding="utf-8", newline="\n")
    print(f"saved     {a.target} ({a.target.stat().st_size / 1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
