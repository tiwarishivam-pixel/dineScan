# DineScan order agent

FastAPI service that runs a LangGraph workflow for a new order. It estimates preparation time and flags special requests.

## Run

From this folder:

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

On macOS or Linux, activate with `source .venv/bin/activate`.

The service listens at http://127.0.0.1:8000.

```bash
curl -X POST http://127.0.0.1:8000/process-order ^
  -H "Content-Type: application/json" ^
  -d "{\"order_id\":\"33333333-3333-4333-8333-333333333333\",\"order_number\":\"D-047\",\"items\":[{\"name\":\"Butter Chicken\",\"quantity\":2,\"notes\":\"less spicy\"}],\"notes\":\"extra naan\"}"
```

## Graph

`graph.py` runs three steps:

1. Analyze item names and notes for special requests.
2. Estimate minutes with quantity rules.
3. Write a short kitchen summary.

No model API key is required.
