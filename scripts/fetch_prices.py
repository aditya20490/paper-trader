"""Fetches recent closing prices and appends them to data/prices.json."""

import json
import os
import urllib.request
from datetime import datetime, timezone, timedelta

IST = timezone(timedelta(hours=5, minutes=30))
DATA_FILE = "data/prices.json"
MAX_POINTS = 60  # keep the last 60 days per stock

SYMBOLS = {
    "RELIANCE.NS": "Reliance Industries",
    "TCS.NS": "Tata Consultancy Services",
    "HDFCBANK.NS": "HDFC Bank",
    "INFY.NS": "Infosys",
    "ITC.NS": "ITC Limited",
}


def load():
    if os.path.exists(DATA_FILE):
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"updated": None, "stocks": {}}


def fetch_price(symbol):
    url = (
        "https://query1.finance.yahoo.com/v8/finance/chart/"
        + symbol
        + "?range=1d&interval=1d"
    )
    req = urllib.request.Request(
        url, headers={"User-Agent": "Mozilla/5.0 (compatible; PaperTrader/1.0)"}
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    price = payload["chart"]["result"][0]["meta"].get("regularMarketPrice")
    if price is None:
        raise ValueError("no price in response")
    return round(float(price), 2)


def main():
    data = load()
    data.setdefault("stocks", {})
    today = datetime.now(IST).strftime("%Y-%m-%d")

    for symbol, name in SYMBOLS.items():
        entry = data["stocks"].setdefault(symbol, {"name": name, "history": []})
        entry.setdefault("name", name)
        history = entry.setdefault("history", [])

        try:
            price = fetch_price(symbol)
        except Exception as exc:
            print("skipped %s (%s)" % (symbol, exc))
            continue

        if history and history[-1]["date"] == today:
            history[-1]["price"] = price
        else:
            history.append({"date": today, "price": price})

        entry["history"] = history[-MAX_POINTS:]
        print("%s -> %s" % (symbol, price))

    data["updated"] = today
    os.makedirs(os.path.dirname(DATA_FILE), exist_ok=True)
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
        f.write("\n")


if __name__ == "__main__":
    main()
