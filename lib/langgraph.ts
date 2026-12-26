import { createBrowserSupabaseClient } from "@/lib/supabase";

export type ProcessOrderItem = {
  name: string;
  quantity: number;
  notes?: string | null;
};

export type ProcessOrderInput = {
  order_id: string;
  order_number: string;
  items: ProcessOrderItem[];
  notes?: string | null;
};

export type ProcessOrderResult = {
  estimated_minutes: number;
  special_flags: string[];
  summary: string;
};

function agentBaseUrl() {
  return (
    process.env.NEXT_PUBLIC_ORDER_AGENT_URL ?? "http://127.0.0.1:8000"
  ).replace(/\/$/, "");
}

export async function processOrderWithAgent(
  input: ProcessOrderInput,
  options: { saveEstimate?: boolean } = {},
): Promise<ProcessOrderResult> {
  const response = await fetch(`${agentBaseUrl()}/process-order`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(`Order agent failed with ${response.status}`);
  }

  const result = (await response.json()) as ProcessOrderResult;

  if (options.saveEstimate !== false) {
    const supabase = createBrowserSupabaseClient();
    const { error } = await supabase
      .from("orders")
      .update({ estimated_minutes: result.estimated_minutes })
      .eq("id", input.order_id);

    if (error) {
      throw new Error(error.message);
    }
  }

  return result;
}
