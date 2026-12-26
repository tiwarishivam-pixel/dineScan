from typing import TypedDict

from langgraph.graph import END, START, StateGraph

SPECIAL_PATTERNS = (
    ("less spicy", "less spicy"),
    ("extra spicy", "extra spicy"),
    ("not spicy", "no spice"),
    ("no spice", "no spice"),
    ("mild", "mild"),
    ("spicy", "spicy"),
    ("allerg", "allergy"),
    ("nut", "allergy"),
    ("gluten", "allergy"),
    ("dairy", "allergy"),
    ("no onion", "no onion"),
    ("no garlic", "no garlic"),
    ("extra", "extra item"),
    ("add ", "extra item"),
)


class OrderItem(TypedDict):
    name: str
    quantity: int
    notes: str | None


class OrderState(TypedDict, total=False):
    order_id: str
    order_number: str
    items: list[OrderItem]
    notes: str | None
    estimated_minutes: int
    special_flags: list[str]
    summary: str


def _text_bits(state: OrderState) -> list[str]:
    bits = [state.get("notes") or ""]
    for item in state.get("items", []):
        bits.append(item.get("notes") or "")
        bits.append(item.get("name") or "")
    return [bit.lower() for bit in bits if bit]


def analyze_order(state: OrderState) -> dict:
    flags: list[str] = []
    for text in _text_bits(state):
        for needle, label in SPECIAL_PATTERNS:
            if needle not in text or label in flags:
                continue
            if label == "spicy" and any(
                existing in flags for existing in ("less spicy", "extra spicy", "no spice")
            ):
                continue
            flags.append(label)
    return {"special_flags": flags}


def estimate_time(state: OrderState) -> dict:
    minutes = 8
    for item in state.get("items", []):
        quantity = max(int(item.get("quantity") or 1), 1)
        name = (item.get("name") or "").lower()
        if any(word in name for word in ("naan", "rice", "water", "soda", "chai", "lassi")):
            minutes += 2 * quantity
        else:
            minutes += 5 * quantity
        if item.get("notes"):
            minutes += 2

    if state.get("notes"):
        minutes += 2
    if "allergy" in state.get("special_flags", []):
        minutes += 3

    return {"estimated_minutes": max(8, min(minutes, 45))}


def summarize_order(state: OrderState) -> dict:
    parts = []
    for item in state.get("items", []):
        label = f"{item.get('quantity', 1)}x {item.get('name', 'item')}"
        if item.get("notes"):
            label = f"{label} ({item['notes']})"
        parts.append(label)

    if state.get("notes"):
        parts.append(state["notes"])

    detail = " + ".join(parts) if parts else "No items"
    minutes = state.get("estimated_minutes", 8)
    return {"summary": f"{detail}. Estimated {minutes} minutes."}


def build_graph():
    graph = StateGraph(OrderState)
    graph.add_node("analyze", analyze_order)
    graph.add_node("estimate", estimate_time)
    graph.add_node("summarize", summarize_order)
    graph.add_edge(START, "analyze")
    graph.add_edge("analyze", "estimate")
    graph.add_edge("estimate", "summarize")
    graph.add_edge("summarize", END)
    return graph.compile()


order_graph = build_graph()


def process_order(payload: dict) -> dict:
    result = order_graph.invoke(
        {
            "order_id": payload["order_id"],
            "order_number": payload["order_number"],
            "items": payload.get("items") or [],
            "notes": payload.get("notes"),
            "special_flags": [],
        }
    )
    return {
        "estimated_minutes": result["estimated_minutes"],
        "special_flags": result["special_flags"],
        "summary": result["summary"],
    }
