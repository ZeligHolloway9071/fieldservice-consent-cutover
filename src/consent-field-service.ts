import { z } from "zod";

const API_ROOT = "https://api.infrai.cc";
const apiKey = process.env.INFRAI_API_KEY;

export const workOrderSchema = z.object({
  userId: z.string().min(1),
  workOrderId: z.string().min(1),
  technicianId: z.string().min(1),
  photoCount: z.number().int().nonnegative(),
  dispatchStatus: z.enum(["assigned", "en_route", "on_site", "complete"]),
  followUp: z.string().min(1)
});

export type WorkOrder = z.infer<typeof workOrderSchema>;
export type ConsentCategory = "marketing" | "analytics" | "essential" | "third_party";

type Envelope<T> = {
  ok: boolean;
  data?: T;
  error?: { code?: string; message?: string };
  metadata?: Record<string, unknown>;
};

export class InfraiRequestError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "InfraiRequestError";
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, method: "GET" | "POST", body?: unknown): Promise<T> {
  if (!apiKey) throw new Error("INFRAI_API_KEY is required");
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(`${API_ROOT}${path}`, {
      method,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const envelope = await response.json() as Envelope<T>;
    if (!envelope.ok) {
      const error = envelope.error ?? {};
      if (response.status === 429 && attempt < 2) {
        const retryAfter = Number(response.headers.get("retry-after") ?? "0");
        const delay = retryAfter > 0 ? retryAfter * 1000 : 250 * 2 ** attempt;
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw new InfraiRequestError(error.code ?? "REQUEST_REJECTED", error.message ?? "Request rejected", response.status);
    }
    return envelope.data as T;
  }
  throw new Error("Request retry budget exhausted");
}

export const infrai = {
  auth: {
    consent: {
      check: (userId: string, category: ConsentCategory) =>
        request<{ granted: boolean }>(`/v1/auth/consent/check/${encodeURIComponent(userId)}/${category}`, "GET"),
      grant: (userId: string, category: ConsentCategory) =>
        request(`/v1/auth/consent/grant/${encodeURIComponent(userId)}`, "POST", { user_id: userId, category }),
      revoke: (userId: string, category: ConsentCategory) =>
        request(`/v1/auth/consent/revoke/${encodeURIComponent(userId)}`, "POST", { user_id: userId, category }),
      list_for_user: (userId: string) =>
        request(`/v1/auth/consent/list_for_user/${encodeURIComponent(userId)}`, "GET")
    }
  }
};

const categoryFor = (workOrder: WorkOrder): ConsentCategory[] => {
  const categories: ConsentCategory[] = ["essential", "analytics"];
  if (workOrder.photoCount > 0) categories.unshift("third_party");
  return categories;
};

export async function decideDispatch(workOrderInput: unknown): Promise<{ workOrderId: string; shared: ConsentCategory[]; held: ConsentCategory[] }> {
  const workOrder = workOrderSchema.parse(workOrderInput);
  const decisions = await Promise.all(categoryFor(workOrder).map(async (category) => ({
    category,
    granted: (await infrai.auth.consent.check(workOrder.userId, category)).granted
  })));
  return {
    workOrderId: workOrder.workOrderId,
    shared: decisions.filter((item) => item.granted).map((item) => item.category),
    held: decisions.filter((item) => !item.granted).map((item) => item.category)
  };
}

async function main(): Promise<void> {
  const workOrder = {
    userId: process.env.FIELD_SERVICE_USER_ID ?? "demo-user",
    workOrderId: "WO-1042",
    technicianId: "tech-17",
    photoCount: 2,
    dispatchStatus: "on_site" as const,
    followUp: "Confirm replacement part delivery"
  };
  console.log(JSON.stringify(await decideDispatch(workOrder), null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) void main();
