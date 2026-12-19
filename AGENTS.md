# AGENTS.md

## What this project is

A tiny helper for **Chai Corner Cafe** that decides whether a customer refund
is allowed. The business rules come from `Cafe refund SOP.pdf` — that PDF is
the only source of truth for policy.

## Layout

- `Cafe refund SOP.pdf` — the source SOP. Do not edit it.
- `refund.py` — the entire implementation. Keep it a **single file**.
- Running `python refund.py` asks 4 questions: days since purchase, bill
  shown?, item opened?, refund amount. Then it prints the decision and stops
  at `ask_manager` (no follow-up manager question).

## The rules (from the SOP)

1. Refund only within 7 days of purchase.
2. The customer must show the bill.
3. Opened food or drink gets no refund.
4. Refunds above ₹500 need manager approval.

Decision order: if any of rules 1-3 fails → `reject`. If they all pass and the
amount is above ₹500 → `ask_manager`. Otherwise → `approve`. Approved refunds
are paid back using the original payment method (cash or UPI), but the
questionnaire does not ask for it, so normal output omits the payout method.

## Conventions

- Python 3.14+, **standard library only** — no third-party dependencies.
- Keep the SOP constants at the top of `refund.py`.
- Keep `evaluate()` a pure function: same request in, same result out.
- When rules change, update the constants and the doctests inside `evaluate()`.
- Do not split the code into modules or add a test directory; embedded doctests
  are the tests.
- Use UTF-8. `₹` may appear in comments/docs, but keep program output ASCII-safe
  (`INR`) so it works on Windows consoles.

## Checks before finishing a change

Doctests, then a few questionnaire runs (PowerShell syntax for piped answers):

```sh
python -m doctest refund.py -v
"4`ny`nn`n200`n" | python refund.py   # approve
"4`ny`nn`n600`n" | python refund.py   # ask manager
"8`ny`nn`n200`n" | python refund.py   # reject (too many days)
```
