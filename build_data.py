"""Compile verified F1VE Award 2026 Excel results into data.js and data.json."""
import json
import math
from pathlib import Path
import numpy as np
import openpyxl
import pandas as pd

APP_DIR = Path(__file__).resolve().parent
PARENT_DIR = APP_DIR.parent
XLSX_PATH = next(PARENT_DIR.glob("*.xlsx"))

VN_SUB = {
    "Driver Of The Year": "Tay đua xuất sắc nhất năm",
    "Worst Performance Driver Of The Year": "Tay đua gây thất vọng nhất năm",
    "Underrated Driver of the Year": "Tay đua bị đánh giá thấp nhất năm",
    "Team of the Year": "Đội đua xuất sắc nhất năm",
    "Worst Team of the Year": "Đội đua tệ nhất năm",
    "Race Of The Year": "Chặng đua hay nhất năm",
    "Most Boring Race Of The Year": "Chặng đua nhàm chán nhất năm",
    "Win of the Year": "Chiến thắng ấn tượng nhất năm",
    "Pole of the Year": "Vị trí Pole ấn tượng nhất năm",
    "Overtake of the Year": "Pha vượt xe đẹp nhất năm",
    "Radio of the Year": "Đoạn Radio ấn tượng nhất năm",
    "Upgrade of the Year": "Gói nâng cấp hiệu quả nhất năm",
    "Strategy of the Year": "Chiến thuật xuất sắc nhất năm",
    "Drama/Incident of the Year": "Sự cố / Drama nổi bật nhất năm",
    "Admin/Mod of the Year": "Quản trị viên (Admin/Mod) của năm",
    "Commentator of the Year": "Bình luận viên của năm",
}

GROUP_MAP = {
    "Driver Of The Year": "drivers",
    "Worst Performance Driver Of The Year": "drivers",
    "Underrated Driver of the Year": "drivers",
    "Team of the Year": "teams_races",
    "Worst Team of the Year": "teams_races",
    "Race Of The Year": "teams_races",
    "Most Boring Race Of The Year": "teams_races",
    "Win of the Year": "moments",
    "Pole of the Year": "moments",
    "Overtake of the Year": "moments",
    "Radio of the Year": "moments",
    "Upgrade of the Year": "tech_community",
    "Strategy of the Year": "tech_community",
    "Drama/Incident of the Year": "tech_community",
    "Admin/Mod of the Year": "tech_community",
    "Commentator of the Year": "tech_community",
}

GROUP_LABELS = {
    "drivers": "Nhóm Tay đua",
    "teams_races": "Đội đua & Chặng đua",
    "moments": "Khoảnh khắc đường đua",
    "tech_community": "Kỹ thuật, Drama & Cộng đồng",
}

wb = openpyxl.load_workbook(XLSX_PATH, data_only=True)
ws_sum = wb["Tong_Hop_Ket_Qua"]
ws_det = wb["Chi_Tiet_Phieu_Bau"]

headers = [str(ws_det.cell(3, c).value).strip() for c in range(1, ws_det.max_column + 1)]
cat_order = headers[3:-1]

det_rows = []
for r in range(4, ws_det.max_row + 1):
    vals = [ws_det.cell(r, c).value for c in range(1, ws_det.max_column + 1)]
    if any(v is not None and str(v).strip() != "" for v in vals):
        det_rows.append({headers[i]: vals[i] for i in range(len(headers))})

df = pd.DataFrame(det_rows)
for col in ["User ID", "Tên Hiển Thị"] + cat_order:
    df[col] = df[col].apply(lambda x: str(x).strip() if pd.notna(x) and str(x).strip() != "" else None)
df["User ID"] = df["User ID"].apply(lambda x: str(int(float(x))) if x and x.replace(".", "").isdigit() else x)
df["STT"] = df["STT"].apply(lambda x: int(x))
df["ts"] = pd.to_datetime(df["Cập Nhật Lúc (GMT+7)"])
df["date"] = df["ts"].dt.strftime("%Y-%m-%d")
df["ts_str"] = df["ts"].dt.strftime("%Y-%m-%d %H:%M:%S")
df["n_voted"] = df[cat_order].notna().sum(axis=1)

# Duplicate display name detection
dup_names = set(df[df["Tên Hiển Thị"].duplicated(keep=False)]["Tên Hiển Thị"].dropna().tolist())

# Summary sheet verbatim
sum_by_cat = {c: [] for c in cat_order}
for r in range(4, ws_sum.max_row + 1):
    cat = ws_sum.cell(r, 1).value
    if cat is not None:
        sum_by_cat[str(cat).strip()].append({
            "choice": str(ws_sum.cell(r, 3).value).strip(),
            "votes": int(ws_sum.cell(r, 4).value),
            "pct_sheet": str(ws_sum.cell(r, 5).value).strip(),
        })

# Build categories with full cross-check
categories = []
mismatches = 0
adm_self_map = {}
for idx, cat in enumerate(cat_order, 1):
    rows = sum_by_cat[cat]
    vc = df[cat].value_counts(dropna=True)
    tot = int(vc.sum())
    probs = vc.values / tot
    hhi = float(np.sum(probs ** 2))
    eff = 1.0 / hhi
    ent = float(-np.sum(probs * np.log2(probs))) / (math.log2(len(vc)) if len(vc) > 1 else 1.0)

    self_votes_map = {}
    if cat == "Admin/Mod of the Year":
        sub = df[df[cat].notna()]
        for _, row in sub.iterrows():
            if row["Tên Hiển Thị"] and row["Tên Hiển Thị"].lower() == row[cat].lower():
                self_votes_map[row[cat]] = self_votes_map.get(row[cat], 0) + 1
        adm_self_map = self_votes_map

    freq = {}
    for r in rows:
        freq[r["votes"]] = freq.get(r["votes"], 0) + 1

    p1_v = rows[0]["votes"]
    p1_pct = p1_v / tot * 100
    prev_v = None
    cur_rank = 0
    cum_v = 0
    items = []
    for i, r in enumerate(rows):
        actual = int(vc.get(r["choice"], 0))
        if actual != r["votes"] or f"{actual/tot*100:.1f}%" != r["pct_sheet"]:
            mismatches += 1
        if r["votes"] != prev_v:
            cur_rank = i + 1
        is_tie = freq[r["votes"]] > 1
        pct = r["votes"] / tot * 100
        cum_v += r["votes"]
        sv = self_votes_map.get(r["choice"], 0)
        items.append({
            "pos": cur_rank,
            "posLabel": f"{cur_rank}=" if is_tie else str(cur_rank),
            "isTie": is_tie,
            "choice": r["choice"],
            "votes": r["votes"],
            "pct": round(pct, 2),
            "pct1": round(pct, 1),
            "gapVotes": r["votes"] - p1_v,
            "gapPp": round(pct - p1_pct, 1),
            "interval": 0 if i == 0 else r["votes"] - prev_v,
            "cumPct": round(cum_v / tot * 100, 1),
            "selfVotes": sv,
        })
        prev_v = r["votes"]

    categories.append({
        "id": cat,
        "order": idx,
        "title": cat,
        "subtitle": VN_SUB[cat],
        "group": GROUP_MAP[cat],
        "groupLabel": GROUP_LABELS[GROUP_MAP[cat]],
        "totalVotes": tot,
        "participationPct": round(tot / len(df) * 100, 1),
        "numChoices": len(items),
        "marginVotes": items[0]["votes"] - items[1]["votes"] if len(items) > 1 else items[0]["votes"],
        "marginPp": round(items[0]["pct1"] - items[1]["pct1"], 1) if len(items) > 1 else 100.0,
        "hhi": round(hhi, 4),
        "effChoices": round(eff, 2),
        "entropy": round(ent, 3),
        "hasTies": any(it["isTie"] for it in items),
        "selfVoteTotal": sum(self_votes_map.values()),
        "items": items,
    })

assert mismatches == 0, f"Cross-check failed with {mismatches} mismatches!"

# Build ballots list
ballots = []
for _, row in df.sort_values("STT").iterrows():
    answers = {c: row[c] for c in cat_order if pd.notna(row[c]) and str(row[c]).strip() != ""}
    flags = []
    # Self-vote admin
    adm = answers.get("Admin/Mod of the Year")
    if adm and row["Tên Hiển Thị"] and row["Tên Hiển Thị"].lower() == adm.lower():
        flags.append("self_admin")
    # Self-vote commentator
    com = answers.get("Commentator of the Year")
    if com and row["Tên Hiển Thị"] and row["Tên Hiển Thị"].lower() == com.lower():
        flags.append("self_comm")
    # Contradictory / intersecting pairs
    doty = answers.get("Driver Of The Year")
    worst = answers.get("Worst Performance Driver Of The Year")
    und = answers.get("Underrated Driver of the Year")
    t_best = answers.get("Team of the Year")
    t_worst = answers.get("Worst Team of the Year")
    if doty and worst and doty == worst:
        flags.append("intersect")
    elif doty and und and doty == und:
        flags.append("intersect")
    elif worst and und and worst == und:
        flags.append("intersect")
    if t_best and t_worst and t_best == t_worst:
        flags.append("intersect")
    if row["Tên Hiển Thị"] in dup_names:
        flags.append("dup_name")
    # Dec 20 15h burst wave
    ts = row["ts"]
    in_burst = (ts >= pd.Timestamp("2026-12-20 15:00:00")) and (ts < pd.Timestamp("2026-12-20 16:00:00"))
    if in_burst:
        flags.append("wave_20_15h")
    if adm or com:
        flags.append("community")

    n_v = int(row["n_voted"])
    tier = "casual" if n_v <= 3 else ("mid" if n_v <= 11 else "core")
    ballots.append({
        "stt": int(row["STT"]),
        "userId": row["User ID"],
        "name": row["Tên Hiển Thị"],
        "ts": row["ts_str"],
        "date": row["date"],
        "nVoted": n_v,
        "tier": tier,
        "flags": flags,
        "answers": answers,
    })

dates = sorted(df["date"].unique().tolist())
payload = {
    "meta": {
        "title": str(ws_sum.cell(1, 1).value).strip(),
        "sourceFile": XLSX_PATH.name,
        "totalBallots": len(ballots),
        "uniqueUsers": int(df["User ID"].nunique()),
        "totalVotes": int(df["n_voted"].sum()),
        "maxPossibleVotes": len(ballots) * len(cat_order),
        "fillRatePct": round(float(df["n_voted"].sum()) / (len(ballots) * len(cat_order)) * 100, 1),
        "avgCategories": round(float(df["n_voted"].mean()), 2),
        "medianCategories": float(df["n_voted"].median()),
        "numCategories": len(categories),
        "totalNominees": sum(c["numChoices"] for c in categories),
        "minTs": df["ts_str"].min(),
        "maxTs": df["ts_str"].max(),
        "durationHours": round((df["ts"].max() - df["ts"].min()).total_seconds() / 3600, 1),
        "mismatches": mismatches,
        "dates": dates,
        "adminSelfVotes": adm_self_map,
    },
    "groups": GROUP_LABELS,
    "categories": categories,
    "ballots": ballots,
}

json_text = json.dumps(payload, ensure_ascii=False, indent=2)
(APP_DIR / "data.json").write_text(json_text, encoding="utf-8")
(APP_DIR / "data.js").write_text(f"window.F1VE_DATA = {json_text};\n", encoding="utf-8")
print(f"Compiled {len(categories)} categories, {payload['meta']['totalNominees']} nominees, {len(ballots)} ballots, {mismatches} mismatches.")
print(f"Wrote data.json ({(APP_DIR / 'data.json').stat().st_size:,} bytes) & data.js")
