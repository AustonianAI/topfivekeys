# Top Five Keys

A simple time value of money calculator built around the top five keys of a financial calculator: **n**, **i**, **PV**, **PMT**, and **FV**.

I created this based on my experience in Southern Methodist University’s CAPE program, which offers Certified Financial Planner (CFP®) education.

In CFP 103, Investments planning, Professor Bryan C. Jackson, CFP®, would frequently prompt us to use “top five keys dot com” as a reminder that many questions can be solved with those five keys.

For example, you can find the geometric annual return of an investment by solving for the interest rate with the time value of money variables, instead of working through the formula by hand.

## Using the calculator

Set 4 values, then click the 5th name to solve.

**End** is the usual case: payments fall at the end of each period. **Beginning** is available under Options when payments fall at the start of the period. **i** is the interest rate per period.

## Clone and install

You need Git, Node.js 20 or newer, and npm.

```bash
git clone https://github.com/AustonianAI/topfivekeys.git
cd topfivekeys
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Other commands:

```bash
npm test
npm run build
npm start
```
