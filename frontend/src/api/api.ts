import { apiFetch, decodeJwt, setTokens, clearTokens, getAccessToken } from "./client";
import type { ApiCategory, ApiCustomer, ApiModifierGroup, ApiProduct, ApiStore } from "./types";

export interface AuthTokenPayload {
  userId: string;
  organizationId: string;
  roleId: string | null;
}

export function currentAuthPayload(): AuthTokenPayload | null {
  const token = getAccessToken();
  if (!token) return null;
  try {
    return decodeJwt<AuthTokenPayload>(token);
  } catch {
    return null;
  }
}

export async function loginWithPassword(email: string, password: string) {
  const data = await apiFetch<{ accessToken: string; refreshToken: string }>("/api/v1/auth/login", {
    method: "POST",
    body: { email, password },
    auth: false,
  });
  setTokens(data.accessToken, data.refreshToken);
  return currentAuthPayload()!;
}

export async function registerOrganization(params: {
  organizationName: string;
  businessType: "retail" | "restaurant" | "salon" | "repair";
  storeName: string;
  fullName: string;
  email: string;
  password: string;
}) {
  const data = await apiFetch<{ accessToken: string; refreshToken: string }>("/api/v1/auth/register", {
    method: "POST",
    body: params,
    auth: false,
  });
  setTokens(data.accessToken, data.refreshToken);
  return currentAuthPayload()!;
}

export async function pinLoginDirectory(organizationId: string) {
  const res = await apiFetch<{ data: Array<{ id: string; full_name: string; display_name: string | null }> }>(
    `/api/v1/users/pin-login-directory?organizationId=${organizationId}`,
    { auth: false }
  );
  return res.data;
}

export async function loginWithPin(organizationId: string, userId: string, pin: string) {
  const data = await apiFetch<{ accessToken: string; refreshToken: string }>("/api/v1/auth/pin-login", {
    method: "POST",
    body: { organizationId, userId, pin },
    auth: false,
  });
  setTokens(data.accessToken, data.refreshToken);
  return currentAuthPayload()!;
}

export function logout() {
  clearTokens();
}

export async function fetchOrganizationStores(organizationId: string): Promise<ApiStore[]> {
  const res = await apiFetch<{ data: ApiStore[] }>(`/api/v1/organizations/${organizationId}/stores`);
  return res.data;
}

export async function fetchCategories(): Promise<ApiCategory[]> {
  const res = await apiFetch<{ data: ApiCategory[] }>("/api/v1/categories");
  return res.data;
}

export async function fetchProducts(params: { search?: string; categoryId?: string } = {}): Promise<ApiProduct[]> {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.categoryId) qs.set("categoryId", params.categoryId);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const res = await apiFetch<{ data: ApiProduct[] }>(`/api/v1/products${suffix}`);
  return res.data;
}

export async function lookupProductByBarcode(barcode: string) {
  return apiFetch<{ product: ApiProduct; variant: ApiProduct["variants"][number] | null }>(
    `/api/v1/products/lookup/${encodeURIComponent(barcode)}`
  );
}

export async function fetchProductModifierGroups(productId: string): Promise<ApiModifierGroup[]> {
  const res = await apiFetch<{ data: ApiModifierGroup[] }>(`/api/v1/products/${productId}/modifier-groups`);
  return res.data;
}

export async function fetchCustomers(search?: string): Promise<ApiCustomer[]> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : "";
  const res = await apiFetch<{ data: ApiCustomer[] }>(`/api/v1/customers${qs}`);
  return res.data;
}

export interface CreateOrderLine {
  productId: string;
  variantId?: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  discountPercent?: number;
  note?: string;
  modifiers?: Array<{ modifierOptionId: string; name: string; priceDeltaCents: number }>;
}

export async function createOrder(params: {
  storeId: string;
  customerId?: string;
  lines: CreateOrderLine[];
  orderDiscountPercent?: number;
  discountCode?: string;
  redeemPoints?: number;
  appointmentId?: string;
}) {
  return apiFetch<any>("/api/v1/orders", { method: "POST", body: params });
}

export async function payOrderCash(orderId: string, amountCents: number, tenderedCents: number) {
  return apiFetch<any>(`/api/v1/orders/${orderId}/payments`, {
    method: "POST",
    body: { method: "cash", amountCents, tenderedCents },
  });
}

export async function payOrderCard(orderId: string, amountCents: number, cardLast4?: string) {
  return apiFetch<any>(`/api/v1/orders/${orderId}/pay-card`, {
    method: "POST",
    body: { amountCents, cardLast4 },
  });
}

export async function payOrderStoreCredit(orderId: string, amountCents: number) {
  return apiFetch<any>(`/api/v1/orders/${orderId}/payments`, {
    method: "POST",
    body: { method: "store_credit", amountCents },
  });
}

export async function validateDiscountCode(code: string) {
  return apiFetch<any>(`/api/v1/discount-codes/validate?code=${encodeURIComponent(code)}`);
}

export async function fetchCustomerLoyalty(customerId: string) {
  return apiFetch<{ balance: number; ledger: any[] }>(`/api/v1/customers/${customerId}/loyalty`);
}

export async function fetchCustomerStoreCredit(customerId: string) {
  return apiFetch<{ balanceCents: number; ledger: any[] }>(`/api/v1/customers/${customerId}/store-credit`);
}

export async function sendReceipt(orderId: string, channel: "email" | "sms", sentTo: string) {
  return apiFetch<any>(`/api/v1/orders/${orderId}/send-receipt`, {
    method: "POST",
    body: { channel, sentTo },
  });
}

export async function fetchOrder(orderId: string) {
  return apiFetch<any>(`/api/v1/orders/${orderId}`);
}

export async function fetchSalesSummary(storeId: string) {
  return apiFetch<any>(`/api/v1/reports/sales-summary?storeId=${storeId}`);
}

export async function fetchSalesByProduct(storeId: string) {
  return apiFetch<{ data: any[] }>(`/api/v1/reports/sales-by-product?storeId=${storeId}`);
}

export async function fetchPaymentMethodReport(storeId: string) {
  return apiFetch<{ data: any[] }>(`/api/v1/reports/payment-methods?storeId=${storeId}`);
}

export async function fetchEndOfDay(storeId: string) {
  return apiFetch<any>(`/api/v1/reports/end-of-day?storeId=${storeId}`);
}

export async function fetchLowStock() {
  return apiFetch<{ data: any[] }>(`/api/v1/reports/low-stock`);
}

export async function fetchOrganization(organizationId: string) {
  return apiFetch<any>(`/api/v1/organizations/${organizationId}`);
}

// --- Restaurant mode: tables, sessions, kitchen ---

export async function fetchTables(storeId: string) {
  return apiFetch<{ data: any[] }>(`/api/v1/tables?storeId=${storeId}`);
}

export async function openTableSession(tableId: string, guestCount: number) {
  return apiFetch<any>(`/api/v1/tables/${tableId}/sessions`, { method: "POST", body: { guestCount } });
}

export async function fetchTableSession(sessionId: string) {
  return apiFetch<any>(`/api/v1/table-sessions/${sessionId}`);
}

export async function addItemsToSession(sessionId: string, lines: CreateOrderLine[], customerId?: string) {
  return apiFetch<any>(`/api/v1/table-sessions/${sessionId}/order`, {
    method: "POST",
    body: { lines, customerId },
  });
}

export async function sendSessionToKitchen(sessionId: string) {
  return apiFetch<{ data: any[] }>(`/api/v1/table-sessions/${sessionId}/send-to-kitchen`, { method: "POST" });
}

export async function closeTableSession(sessionId: string) {
  return apiFetch<any>(`/api/v1/table-sessions/${sessionId}/close`, { method: "POST" });
}

export async function fetchKitchenOrders(storeId: string) {
  return apiFetch<{ data: any[] }>(`/api/v1/kitchen/orders?storeId=${storeId}`);
}

export async function updateLineKitchenStatus(lineId: string, status: string) {
  return apiFetch<any>(`/api/v1/order-line-items/${lineId}/kitchen-status`, { method: "PUT", body: { status } });
}

// --- Salon mode: service providers & appointments ---

export async function fetchServiceProviders() {
  return apiFetch<{ data: any[] }>(`/api/v1/service-providers`);
}

export async function fetchAppointments(storeId: string, date: string) {
  return apiFetch<{ data: any[] }>(`/api/v1/appointments?storeId=${storeId}&date=${date}`);
}

export async function createAppointment(params: {
  storeId: string;
  serviceProviderId: string;
  customerId?: string;
  startAt: string;
  services: Array<{ productId: string }>;
  notes?: string;
}) {
  return apiFetch<any>(`/api/v1/appointments`, { method: "POST", body: params });
}

export async function updateAppointment(id: string, params: { status?: string; notes?: string }) {
  return apiFetch<any>(`/api/v1/appointments/${id}`, { method: "PUT", body: params });
}

export async function cancelAppointment(id: string) {
  return apiFetch<any>(`/api/v1/appointments/${id}`, { method: "DELETE" });
}

// --- Repair mode: work orders ---

export async function fetchWorkOrders(storeId: string, status?: string) {
  const qs = status ? `&status=${status}` : "";
  return apiFetch<{ data: any[] }>(`/api/v1/work-orders?storeId=${storeId}${qs}`);
}

export async function fetchWorkOrder(id: string) {
  return apiFetch<any>(`/api/v1/work-orders/${id}`);
}

export async function createWorkOrder(params: {
  storeId: string;
  customerId?: string;
  deviceType: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  conditionNotes?: string;
  accessories?: string;
  problemDescription?: string;
}) {
  return apiFetch<any>(`/api/v1/work-orders`, { method: "POST", body: params });
}

export async function updateWorkOrderStatus(id: string, status: string) {
  return apiFetch<any>(`/api/v1/work-orders/${id}`, { method: "PUT", body: { status } });
}

export async function addWorkOrderItems(id: string, lines: CreateOrderLine[]) {
  return apiFetch<any>(`/api/v1/work-orders/${id}/items`, { method: "POST", body: { lines } });
}
