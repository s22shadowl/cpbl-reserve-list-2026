"""Official reserve list data: python -m scraper.official

scraper/official/2027.json (hand-curated from the league announcement, if present) -> docs/data/official.json.
"""

import argparse
import json
import logging
import re
import sys
from pathlib import Path
from typing import List, Optional

from scraper.models import PLAYER_ID, TEAM_CODES

LIST_SEASON = 2027  # year of the reserve list; models.SEASON (2026) is the stats/rookie season
REPO = Path(__file__).resolve().parent.parent
log = logging.getLogger(__name__)

OUT_REASONS = ("removed", "fa")

def _check_out(out, teams: dict) -> dict:
    if not isinstance(out, dict) or not all(isinstance(v, list) for v in out.values()):
        raise ValueError("out 必須是 {球隊代碼: [球員 ID, ...]}")
    for code, ids in out.items():
        if code not in TEAM_CODES:
            raise ValueError(f"out 有未知的球隊代碼 {code!r}（可用：{', '.join(TEAM_CODES)}）")
        for pid in ids:
            if not (isinstance(pid, str) and PLAYER_ID.fullmatch(pid)):
                raise ValueError(f"out 的 {code} 球員 ID {pid!r} 必須是 10 碼數字字串")
        both = sorted(set(ids) & set(teams.get(code, [])))
        if both:
            raise ValueError(f"{code} 的 {both} 同時在 teams 與 out")
    return out

def _check_out_other(other) -> list:
    if not isinstance(other, list):
        raise ValueError("outOther 必須是陣列")
    for e in other:
        if not (isinstance(e, dict) and e.get("team") in TEAM_CODES and isinstance(e.get("name"), str) and e["name"]
                and e.get("reason") in OUT_REASONS):
            raise ValueError(f"outOther 項目 {e!r} 必須有 team（球隊代碼）、name、reason（{'／'.join(OUT_REASONS)}）")
    return other

def build_official(src: dict) -> dict:
    if not isinstance(src, dict) or not isinstance(src.get("season"), int):
        raise ValueError("season 必須是整數")
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", str(src.get("updated", ""))):
        raise ValueError("updated 必須是 YYYY-MM-DD")
    teams = src.get("teams")
    if not isinstance(teams, dict) or not all(isinstance(v, list) for v in teams.values()):
        raise ValueError("teams 必須是 {球隊代碼: [球員 ID, ...]}")
    for code, ids in teams.items():
        if code not in TEAM_CODES:
            raise ValueError(f"未知的球隊代碼 {code!r}（可用：{', '.join(TEAM_CODES)}）")
        for pid in ids:
            if not (isinstance(pid, str) and PLAYER_ID.fullmatch(pid)):
                raise ValueError(f"{code} 的球員 ID {pid!r} 必須是 10 碼數字字串")
    out = _check_out(src.get("out") or {}, teams)
    return {"season": src["season"], "updated": src["updated"], "teams": {c: sorted(ids) for c, ids in teams.items()},
            "out": {c: sorted(ids) for c, ids in out.items()}, "outOther": _check_out_other(src.get("outOther") or []),
            "league": src.get("league")}


def _write(path: Path, data: dict) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    log.info("已寫入 %s", path)


def main(argv: Optional[List[str]] = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.parse_args(argv)
    src = REPO / "scraper/official" / f"{LIST_SEASON}.json"
    if not src.exists():
        log.info("找不到 %s，略過（官方名單公布後再整理）", src)
        return 0
    try:
        data = build_official(json.loads(src.read_text(encoding="utf-8")))
    except ValueError as e:
        log.error("錯誤：%s：%s", src, e)
        return 1
    _write(REPO / "docs/data/official.json", data)
    return 0


if __name__ == "__main__":
    sys.exit(main())
