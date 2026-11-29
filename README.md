# Paper Trader

A fake-money stock trading bot that runs entirely on GitHub Pages.

- ₹1,00,000 of virtual money, saved in your browser
- A GitHub Action fetches real Indian stock prices once a day
- The bot follows one simple rule and explains every trade in plain English
- No real money, no API keys, no Vercel, no environment variables

## Setup

1. Settings → Pages → Source: Deploy from a branch → main → /(root) → Save
2. Actions tab → "Update stock prices" → Run workflow
3. Open the Pages link after a couple of minutes

The prices in `data/prices.json` at first are **sample data** so you can see
the bot work immediately. Once the Action runs, real prices start being added.# paper-trader
