import type {
  AdminEcuRequestRow,
  AdminOverview,
  AdminUserRow,
  AdminVehicleRow,
  AuthUser,
  CatalogEcuItem,
  ComponentConnector,
  EcuAccessStatus,
  EcuConnector,
  EcuPin,
  PinTypeDefinition,
  SubscriptionPlan,
  TechnicianRow,
  VehicleDetail,
  VehicleSummary,
  WireColorDefinition,
  WireColorTranslation,
} from '../types';

const BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_STORAGE_KEY = 'pinoutlab_auth_token';

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE}${url}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: res.statusText }));
    const err = new Error(errBody.error || `Error HTTP ${res.status}`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  // Auth & Public Plans
  listPublicPlans: () => request<SubscriptionPlan[]>('/auth/plans'),
  login: (email: string, password: string) =>
    request<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: {
    full_name: string;
    email: string;
    password: string;
    role: 'subscriber' | 'technician';
    plan_code?: string;
    contracted_ecus?: number;
  }) =>
    request<{ token: string; user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  getMe: () => request<AuthUser>('/auth/me'),
  updateProfile: (payload: {
    full_name?: string;
    current_password?: string;
    new_password?: string;
  }) =>
    request<AuthUser>('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  changePlan: (plan_id: number, contracted_ecus?: number) =>
    request<AuthUser>('/auth/change-plan', {
      method: 'POST',
      body: JSON.stringify({ plan_id, ...(contracted_ecus !== undefined ? { contracted_ecus } : {}) }),
    }),

  // Subscriber's own Technicians
  listMyTechnicians: () => request<TechnicianRow[]>('/auth/my-technicians'),
  createMyTechnician: (payload: {
    full_name: string;
    email: string;
    password: string;
    can_create: boolean;
    can_edit: boolean;
    can_export: boolean;
    notes?: string;
  }) =>
    request<TechnicianRow>('/auth/my-technicians', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMyTechnician: (id: number, payload: Partial<TechnicianRow>) =>
    request<TechnicianRow>(`/auth/my-technicians/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteMyTechnician: (id: number) =>
    request<void>(`/auth/my-technicians/${id}`, { method: 'DELETE' }),

  // Admin Control Panel
  getAdminOverview: () => request<AdminOverview>('/admin/overview'),
  listAdminUsers: () => request<AdminUserRow[]>('/admin/users'),
  createAdminUser: (payload: Record<string, unknown>) =>
    request<AdminUserRow>('/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAdminUser: (id: number, payload: Record<string, unknown>) =>
    request<AdminUserRow>(`/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteAdminUser: (id: number) =>
    request<void>(`/admin/users/${id}`, { method: 'DELETE' }),
  listAdminPlans: () => request<SubscriptionPlan[]>('/admin/plans'),
  createAdminPlan: (payload: Partial<SubscriptionPlan>) =>
    request<SubscriptionPlan>('/admin/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAdminPlan: (id: number, payload: Partial<SubscriptionPlan>) =>
    request<SubscriptionPlan>(`/admin/plans/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  listAdminVehicles: () => request<AdminVehicleRow[]>('/admin/vehicles'),
  updateVehicleVisibility: (id: number, is_public_catalog: boolean) =>
    request<{ id: number; is_public_catalog: boolean }>(`/admin/vehicles/${id}/visibility`, {
      method: 'PUT',
      body: JSON.stringify({ is_public_catalog }),
    }),
  listAdminEcuRequests: () => request<AdminEcuRequestRow[]>('/admin/ecu-requests'),
  reviewAdminEcuRequest: (
    id: number,
    payload: { status: EcuAccessStatus; admin_notes?: string; force?: boolean }
  ) =>
    request<Record<string, unknown>>(`/admin/ecu-requests/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  assignAdminEcuAccess: (payload: {
    user_id: number;
    vehicle_id: number;
    admin_notes?: string;
    force?: boolean;
  }) =>
    request<Record<string, unknown>>('/admin/ecu-access', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteAdminEcuAccess: (id: number) =>
    request<void>(`/admin/ecu-access/${id}`, { method: 'DELETE' }),

  // Subscriber Catalog & ECU Requests
  listCatalogEcus: () => request<CatalogEcuItem[]>('/vehicles/catalog'),
  requestCatalogEcu: (vehicleId: number, request_notes?: string) =>
    request<Record<string, unknown>>(`/vehicles/${vehicleId}/request`, {
      method: 'POST',
      body: JSON.stringify({ request_notes: request_notes ?? '' }),
    }),
  cancelCatalogEcuRequest: (vehicleId: number) =>
    request<void>(`/vehicles/${vehicleId}/request`, { method: 'DELETE' }),

  // Pin Types / Custom Colors
  listPinTypes: () => request<PinTypeDefinition[]>('/pin-types'),
  createPinType: (payload: {
    label: string;
    short_label: string;
    voltage_hint?: string;
    color_hex: string;
    is_dark_surface?: boolean;
  }) =>
    request<PinTypeDefinition>('/pin-types', { method: 'POST', body: JSON.stringify(payload) }),
  updatePinType: (
    id: number,
    payload: {
      label?: string;
      short_label?: string;
      voltage_hint?: string;
      color_hex?: string;
      is_dark_surface?: boolean;
    }
  ) =>
    request<PinTypeDefinition>(`/pin-types/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deletePinType: (id: number) =>
    request<void>(`/pin-types/${id}`, { method: 'DELETE' }),

  // Wire Colors
  listWireColors: () => request<WireColorDefinition[]>('/wire-colors'),
  createWireColor: (payload: {
    code: string;
    name: string;
    primary_hex: string;
    stripe_hex?: string;
  }) =>
    request<WireColorDefinition>('/wire-colors', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWireColor: (
    id: number,
    payload: {
      code?: string;
      name?: string;
      primary_hex?: string;
      stripe_hex?: string;
    }
  ) =>
    request<WireColorDefinition>(`/wire-colors/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteWireColor: (id: number) =>
    request<void>(`/wire-colors/${id}`, { method: 'DELETE' }),

  // Wire Color Translations (Spanish / Alias -> Standard Wire Code)
  listWireColorTranslations: () =>
    request<WireColorTranslation[]>('/wire-colors/translations'),
  createWireColorTranslation: (payload: {
    source_term: string;
    target_code: string;
    notes?: string;
  }) =>
    request<WireColorTranslation>('/wire-colors/translations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWireColorTranslation: (
    id: number,
    payload: { source_term?: string; target_code?: string; notes?: string }
  ) =>
    request<WireColorTranslation>(`/wire-colors/translations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteWireColorTranslation: (id: number) =>
    request<void>(`/wire-colors/translations/${id}`, { method: 'DELETE' }),

  // Vehicles
  listVehicles: () => request<VehicleSummary[]>('/vehicles'),
  getVehicle: (id: number) => request<VehicleDetail>(`/vehicles/${id}`),
  createVehicle: (payload: Partial<VehicleSummary>) =>
    request<VehicleSummary>('/vehicles', { method: 'POST', body: JSON.stringify(payload) }),
  cloneVehicle: (id: number) =>
    request<VehicleSummary>(`/vehicles/${id}/clone`, { method: 'POST' }),
  updateVehicle: (id: number, payload: Partial<VehicleSummary>) =>
    request<VehicleSummary>(`/vehicles/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteVehicle: (id: number) =>
    request<void>(`/vehicles/${id}`, { method: 'DELETE' }),

  // ECU Connectors
  createEcuConnector: (payload: {
    vehicle_id: number;
    name: string;
    code: string;
    shell_color: string;
    rows: number;
    cols: number;
    numbering_type: string;
    numbering_direction: string;
    notes?: string;
    validated?: boolean;
  }) =>
    request<EcuConnector>('/ecu-connectors', { method: 'POST', body: JSON.stringify(payload) }),
  updateEcuConnector: (
    id: number,
    payload: Partial<EcuConnector> & { relabel_pins?: boolean }
  ) =>
    request<EcuConnector>(`/ecu-connectors/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteEcuConnector: (id: number) =>
    request<void>(`/ecu-connectors/${id}`, { method: 'DELETE' }),
  reorderEcuConnectors: (vehicle_id: number, ordered_ids: number[]) =>
    request<{ ok: boolean }>('/ecu-connectors/reorder', {
      method: 'PUT',
      body: JSON.stringify({ vehicle_id, ordered_ids }),
    }),

  // ECU Pins
  updateEcuPin: (id: number, payload: Partial<EcuPin>) =>
    request<EcuPin>(`/pins/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  clearEcuPin: (id: number) =>
    request<EcuPin>(`/pins/${id}/clear`, { method: 'POST' }),
  bulkImportPins: (payload: {
    vehicle_id: number;
    overwrite_empty?: boolean;
    items: Array<{
      ecu_connector_id: number;
      pin_label: string;
      pin_type?: string;
      category?: string;
      subcategory?: string;
      function_label?: string;
      wire_color?: string;
      voltage_note?: string;
      circuit_code?: string;
      notes?: string;
      validated?: boolean;
      is_free_pin?: boolean;
    }>;
  }) =>
    request<{
      ok: boolean;
      updated_count: number;
      not_found_count: number;
      not_found: string[];
    }>('/pins/bulk-import', { method: 'POST', body: JSON.stringify(payload) }),

  // Component Connectors
  createComponentConnector: (payload: {
    vehicle_id: number;
    name: string;
    code: string;
    accent_color: string;
    rows: number;
    cols: number;
    numbering_type: 'alpha' | 'numeric';
    notes?: string;
    validated?: boolean;
    pins: Array<{
      row_index: number;
      col_index: number;
      pin_label: string;
      ecu_pin_id: number | null;
      pin_type: string;
      function_label: string;
      wire_color: string;
      voltage_note: string;
      notes?: string;
    }>;
  }) =>
    request<ComponentConnector>('/component-connectors', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateComponentConnector: (
    id: number,
    payload: {
      name?: string;
      code?: string;
      accent_color?: string;
      rows?: number;
      cols?: number;
      numbering_type?: 'alpha' | 'numeric';
      notes?: string;
      validated?: boolean;
      pins?: Array<{
        row_index: number;
        col_index: number;
        pin_label: string;
        ecu_pin_id: number | null;
        pin_type: string;
        function_label: string;
        wire_color: string;
        voltage_note: string;
        notes?: string;
      }>;
    }
  ) =>
    request<ComponentConnector>(`/component-connectors/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteComponentConnector: (id: number) =>
    request<void>(`/component-connectors/${id}`, { method: 'DELETE' }),
  reorderComponentConnectors: (vehicle_id: number, ordered_ids: number[]) =>
    request<{ ok: boolean }>('/component-connectors/reorder', {
      method: 'PUT',
      body: JSON.stringify({ vehicle_id, ordered_ids }),
    }),
};
