"""Customer refund decisions for Chai Corner Cafe.

A single-file, dependency-free implementation of ``Cafe refund SOP.pdf``.
The business rules live in the constants below; keep them in sync with the SOP.

Run the questionnaire with ``python refund.py`` (4 questions), or check the
embedded examples with ``python -m doctest refund.py -v``.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import date, timedelta
from enum import Enum

# ---------------------------------------------------------------------------
# SOP rules (source of truth: "Cafe refund SOP.pdf")
# ---------------------------------------------------------------------------

REFUND_WINDOW_DAYS = 7       # rule 1: only within 7 days of purchase
MANAGER_APPROVAL_OVER = 500  # rule 4: strictly greater than ₹500

# ---------------------------------------------------------------------------
# Types
# ---------------------------------------------------------------------------


class PaymentMethod(str, Enum):
    """How the customer paid; refunds go back the same way."""

    CASH = "cash"
    UPI = "upi"


class Decision(str, Enum):
    """Outcome of checking a request against the SOP."""

    APPROVE = "approve"
    ASK_MANAGER = "ask_manager"
    REJECT = "reject"


@dataclass(frozen=True)
class RefundRequest:
    """The facts needed to decide a refund request."""

    purchase_date: date
    request_date: date
    bill_presented: bool
    item_opened: bool
    amount: float  # rupees
    paid_by: PaymentMethod | None = None  # not asked in the questionnaire

    @property
    def age_days(self) -> int:
        """Days between purchase and request (negative means impossible)."""
        return (self.request_date - self.purchase_date).days


@dataclass(frozen=True)
class RefundResult:
    """Decision, why it was reached, and how to pay it back if approved."""

    decision: Decision
    reason: str
    refund_method: PaymentMethod | None = None

    @property
    def approved(self) -> bool:
        return self.decision is Decision.APPROVE


# ---------------------------------------------------------------------------
# Decision logic
# ---------------------------------------------------------------------------


def evaluate(request: RefundRequest) -> RefundResult:
    """Apply rules 1-3 as hard gates, then rule 4.

    >>> purchase = date(2026, 1, 1)
    >>> def check(**changes):
    ...     fields = dict(purchase_date=purchase, request_date=date(2026, 1, 5),
    ...                   bill_presented=True, item_opened=False, amount=200)
    ...     fields.update(changes)
    ...     return evaluate(RefundRequest(**fields)).decision.value
    >>> check()
    'approve'
    >>> check(amount=500)
    'approve'
    >>> check(amount=501)
    'ask_manager'
    >>> check(request_date=date(2026, 1, 9))
    'reject'
    >>> check(bill_presented=False)
    'reject'
    >>> check(item_opened=True)
    'reject'
    """
    if not 0 <= request.age_days <= REFUND_WINDOW_DAYS:
        return RefundResult(
            Decision.REJECT,
            f"outside the {REFUND_WINDOW_DAYS}-day window",
            request.paid_by,
        )
    if not request.bill_presented:
        return RefundResult(Decision.REJECT, "no bill shown", request.paid_by)
    if request.item_opened:
        return RefundResult(Decision.REJECT, "item was opened", request.paid_by)
    if request.amount <= 0:
        return RefundResult(Decision.REJECT, "amount must be positive", request.paid_by)
    if request.amount > MANAGER_APPROVAL_OVER:
        return RefundResult(
            Decision.ASK_MANAGER,
            f"above {MANAGER_APPROVAL_OVER:g} INR - manager approval required",
            request.paid_by,
        )
    return RefundResult(Decision.APPROVE, "within policy", request.paid_by)


def apply_manager_decision(result: RefundResult, approved: bool) -> RefundResult:
    """Resolve an ``ask_manager`` result once the manager says yes or no."""
    if result.decision is not Decision.ASK_MANAGER:
        return result
    if approved:
        return replace(result, decision=Decision.APPROVE, reason="manager approved")
    return replace(result, decision=Decision.REJECT, reason="manager denied")


def format_result(result: RefundResult) -> str:
    """Turn a result into a one-line message for the cashier.

    >>> result = RefundResult(Decision.APPROVE, "within policy")
    >>> format_result(result)
    'APPROVE: within policy'
    >>> format_result(replace(result, refund_method=PaymentMethod.UPI))
    'APPROVE: within policy; refund via upi'
    """
    text = f"{result.decision.value.replace('_', ' ').upper()}: {result.reason}"
    if result.approved and result.refund_method is not None:
        text += f"; refund via {result.refund_method.value}"
    return text


# ---------------------------------------------------------------------------
# Questionnaire
# ---------------------------------------------------------------------------


def ask_int(prompt: str, minimum: int = 0) -> int:
    """Ask for a whole number, re-prompting until it is valid."""
    while True:
        try:
            value = int(input(f"{prompt}: ").strip())
        except ValueError:
            print("Please enter a whole number.")
            continue
        if value < minimum:
            print(f"Please enter {minimum} or more.")
            continue
        return value


def ask_yes_no(prompt: str) -> bool:
    """Ask a yes/no question, re-prompting until the answer is y or n."""
    while True:
        answer = input(f"{prompt} (y/n): ").strip().lower()
        if answer in {"y", "yes"}:
            return True
        if answer in {"n", "no"}:
            return False
        print("Please answer y or n.")


def ask_amount(prompt: str) -> float:
    """Ask for a positive refund amount in rupees."""
    while True:
        try:
            value = float(input(f"{prompt}: ").strip())
        except ValueError:
            print("Please enter an amount in INR.")
            continue
        if value <= 0:
            print("Amount must be greater than zero.")
            continue
        return value


def ask_questions() -> RefundRequest:
    """Ask the four SOP questions and build a request from the answers."""
    print("Refund check - 4 questions")
    days = ask_int("1. How many days ago was the purchase?")
    bill = ask_yes_no("2. Did the customer bring the bill?")
    opened = ask_yes_no("3. Was the food or drink opened?")
    amount = ask_amount("4. What is the refund amount (INR)?")

    today = date.today()
    return RefundRequest(
        purchase_date=today - timedelta(days=days),
        request_date=today,
        bill_presented=bill,
        item_opened=opened,
        amount=amount,
    )


def main() -> int:
    try:
        request = ask_questions()
    except (EOFError, KeyboardInterrupt):
        print("\nCancelled.")
        return 130

    print(format_result(evaluate(request)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
