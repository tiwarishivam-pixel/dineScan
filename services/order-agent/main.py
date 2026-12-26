from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from graph import process_order

app = FastAPI(title="DineScan Order Agent")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)


class OrderItemIn(BaseModel):
    name: str
    quantity: int = Field(ge=1)
    notes: str | None = None


class ProcessOrderIn(BaseModel):
    order_id: str
    order_number: str
    items: list[OrderItemIn]
    notes: str | None = None


class ProcessOrderOut(BaseModel):
    estimated_minutes: int
    special_flags: list[str]
    summary: str


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/process-order", response_model=ProcessOrderOut)
def process_order_endpoint(body: ProcessOrderIn) -> ProcessOrderOut:
    result = process_order(body.model_dump())
    return ProcessOrderOut(**result)
