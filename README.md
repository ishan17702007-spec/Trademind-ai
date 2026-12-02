# TradeMind AI – Trading Analytics, Journal & Risk Management Platform

## About TradeMind AI

TradeMind AI is a trading analytics and journal platform that I created to help traders understand their trading performance and improve their trading habits.

Most traders focus only on how much profit or loss . But there is much more to trading than that. It is also important to understand why we win, why we lose, which sessions work best, which mistakes we repeat, and how we manage our risk.

That is the main idea behind TradeMind AI.

It brings trading statistics, journaling, performance analysis, risk management, planning, and AI-assisted insights together in one place.

The platform has different sections, and each section has its own purpose.

## Main Features

### 1. Dashboard

The dashboard gives a complete overview of trading performance.

It shows:

- Net P&L, total profit and total loss.
- Win rate and profit factor.
- Equity curve from the beginning to the end.
- Total trades, winning trades and losing trades.
- Largest winning and losing trades.
- Average trade duration.
- Risk score.
- Average winner and average loser.
- Maximum winning and losing streaks.

It helps traders understand their overall performance without checking every trade individually.

### 2. Import Trades

This section allows traders to import their trading history using CSV files.

Traders can download their trade history from supported trading platforms or brokers and upload the exported file into TradeMind AI.

The imported trades are then used for performance analysis and other features.

### 3. Daily Trade Import

This section is made for importing only the trades taken on a particular day.

Users can select their trading account, choose the date, and upload that day's trading data through a CSV file.

### 4. Import History

This section keeps track of previous trade imports so users can review their imported trading data.

### 5. Calendar Journal

This is one of the most important sections of TradeMind AI.

It displays a calendar showing daily trading performance.

- Green indicates a profitable day.
- Red indicates a losing day.
- Each day displays its profit or loss.

When a user clicks on a particular date, they can see:

- Net P&L of that day.
- Total trades and win rate.
- Daily performance.
- AI-assisted daily grading from A to F.
- Discipline and risk score.
- Detected mistakes such as overtrading, low win rate and poor setup quality.
- Suggestions for improving future performance.
- Complete trade history for that day.
- Best trade and worst trade.
- Trade holding duration.

The purpose is to help traders review not just their profits and losses, but also the quality of their trading decisions.

### 6. Day Journal

The Day Journal allows traders to write about their trading experience.

They can record:

- Why they entered a trade.
- How they felt before and after entering.
- What went right and what went wrong.
- Their emotions and psychology.
- Lessons learned from the day.
- Their plan for tomorrow.

This helps traders understand their mindset and keep a record of their trading journey.

### 7. Strategy Center

The Strategy Center allows users to create and manage their trading strategies.

Users can add:

- Strategy name and description.
- Strategy status (Testing, Active or Retired).
- Timeframes and trading sessions.
- Trading symbols.
- Entry and exit conditions.
- Win rate and risk-to-reward ratio.
- Maximum trades per day.
- Confluence factors.
- Pre-trade checklist.
- Tags and additional notes.

It helps traders organise their strategies instead of keeping everything in their minds or scattered notes.

### 8. MT5 Auto Bot Maker

The MT5 Auto Bot Maker is a feature designed to help traders create the basic structure of their own MetaTrader 5 trading bots.

Users can enter five main types of information:

1. **Basic Details:** Bot name, version, description, timeframe, trading direction, market and tags.
2. **Entry Conditions:** Define the conditions under which the bot should enter trades.
3. **Risk and Exit Settings:** Configure stop loss, take profit, risk-to-reward ratio, position sizing, fixed lot size and daily limits.
4. **Filters:** Add session filters, trend filters using indicators such as EMA, ADX and ATR, and minimum volatility conditions.
5. **Preview and Save:** Preview the bot configuration and save it.

The builder generates MQL5 code with commented placeholders for entry conditions.

**Important:** This feature is still under development. The generated code provides the basic structure, but the actual trading logic for the placeholder conditions must be implemented and completed in MetaEditor before the bot can be used.

### 9. Pattern Discovery

Pattern Discovery helps traders understand patterns in their historical trading data.

It analyses different areas:

**Risk Patterns**

- Identifies possible reasons for losing profits.
- Looks at large lot sizes and trading after consecutive losses.
- Shows confidence levels for detected patterns.

**Session Analysis**

- Identifies the most profitable and underperforming sessions.
- Compares profit, loss and trading activity across sessions.

**Day and Time Analysis**

- Finds the best and worst trading days.
- Identifies profitable and unprofitable hours.
- Analyses trade duration and holding behaviour.

**Winning and Losing Trade Patterns**

- Compares buy and sell trades.
- Shows average duration, lot size, profit and commission.
- Identifies top symbols, best hours, sessions and days for winning trades.
- Shows the corresponding patterns for losing trades.

The aim is to help traders discover habits and patterns they might not notice themselves.

Confidence levels help users understand how strongly a pattern is supported by their available trading data.

### 10. Reports Center

The Reports Center provides daily, weekly and monthly performance reports.

Reports can include:

- Overall P&L and number of trades.
- Win rate.
- Best and worst trading days.
- Strongest and weakest habits.
- Best and worst setups.
- Areas that need improvement.
- Suggestions and action plans for the next period.

Monthly reports also include an overall performance grade from A to F.

Weekly and monthly reports help traders review their progress over longer periods.

### 11. Risk Center

The Risk Center focuses on understanding and improving trading risk.

It provides:

- Risk warnings based on trading data.
- Risk management recommendations.
- Suggestions for reducing risky trading behaviour.
- A risk improvement plan.

The purpose is to help traders become more disciplined with their risk.

### 12. Plan Center

The Plan Center helps traders create structured trading and improvement plans.

It includes:

**Weekly Plan**

- Current trading situation.
- Strengths and weaknesses.
- Focus areas for the next week.
- Rules to follow during the next week.

**Monthly Plan**

- Profit goals.
- Risk goals.
- Discipline goals.
- Habit goals.
- Progress tracker.

**Improvement Plan**

It ranks improvement suggestions according to their expected impact on performance.

For example:

- Standardise position sizing.
- Reduce unnecessary trades.
- Set a maximum number of trades per day.
- Avoid underperforming trading sessions.

These suggestions are intended to help traders work on their weaknesses.

### 13. Analytics

The Analytics page provides a deeper look at trading performance.

It includes several types of analysis:

**Overview**

- Monthly and daily P&L.
- Buy and sell performance.
- Winning and losing trades.
- Performance curves.

**Session Analysis**

- Best and worst sessions.
- Profit factor and win rate for each session.
- Number of trades in each session.

**Time Analysis**

- Best and worst trading hours.
- Best and worst trading days.
- Trade duration analysis.

**Symbol Analysis**

- Most profitable and least profitable trading symbols.
- Total P&L for each symbol.

**Behaviour Analysis**

- Possible overtrading.
- Inconsistent risk.
- Revenge trading.
- Other trading behaviour patterns.

**Best and Worst Performance**

- Best and worst day.
- Best and worst symbol.
- Best and worst month.
- Performance ranking across the days of the week.

This page helps traders understand exactly where their performance is coming from.

### 14. AI Coach

The AI Coach provides trading-related insights based on available performance information.

It includes:

- Daily reports.
- Weekly reports.
- Monthly reports.
- Trading strengths and weaknesses.
- Behaviour observations.
- Identified patterns.
- Warnings and improvement suggestions.

The purpose is to help traders review their performance and understand what they should work on next.

### 15. AI Chat

AI Chat is designed as a place where traders can ask questions about their trading performance and receive assistance.

Some suggested questions are already included in the interface.

**Current status:** Full AI API integration is not yet configured. An API key and the required configuration still need to be added to enable live AI-powered responses.

### 16. Achievements

The Achievements page rewards traders for reaching different trading milestones.

It includes badges for:

- Completing a certain number of trades.
- Winning streaks.
- Trading consistently for 30 or more consecutive days.
- Profitable weeks and months.
- Profit milestones such as $1K, $5K, $10K and $50K.
- Risk management achievements.
- Trading accuracy.
- Maintaining a trading journal.

It adds a motivational element to the trading journey and encourages consistency.

### 17. Calculators

The Calculator section helps traders calculate their position size and trading requirements.

Users can work with:

- Account capital.
- Position size and lot size.
- Profit targets.
- Multipliers.

It helps traders plan their positions before entering a trade.

## Technologies Used

The project uses the following technologies:

- **Next.js** – Application framework.
- **React** – User interface.
- **TypeScript** – Application development.
- **Tailwind CSS** – Styling.
- **Supabase** – Backend services and database.
- **OpenAI API** – AI integration.
- **Recharts** – Charts and data visualisation.
- **PapaParse** – CSV file processing.

## How to Run the Project

### Requirements

- Node.js
- npm
- Supabase account and configuration for the connected backend features.

### Installation

Clone the repository:

```bash
git clone https://github.com/YOUR-GITHUB-USERNAME/Trademind-ai.git
```

Open the project folder:

```bash
cd Trademind-ai
```

Install the dependencies:

```bash
npm install
```

Configure the required environment variables in a local `.env` file. Use the variable names expected by the project.

Start the development server:

```bash
npm run dev
```

Open the following address in your browser:

```text
http://localhost:3000
```

### Production Build

To create a production build, run:

```bash
npm run build
```

## My Goal with TradeMind AI

My goal with TradeMind AI is to build something that helps traders improve beyond just looking at profit and loss.

I wanted to bring trading data, psychology, discipline, risk management and performance analysis together in one platform.

A trader should be able to look at their history, understand their mistakes, identify their strengths and make a better plan for the next trading day.

**TradeMind AI – Understand Your Trades. Discover Your Patterns. Improve Your Trading.**
