export type UserRole = 'admin' | 'subscriber' | 'technician';
export type SubscriptionStatus = 'active' | 'pending' | 'expired' | 'cancelled';

export interface SubscriptionPlan {
  id: number;
  code: string;
  name: string;
  price_usd: number;
  max_ecus: number | null;
  allow_export: boolean;
  allow_create: boolean;
  allow_edit: boolean;
  max_technicians: number | null;
  description: string;
  is_active: boolean;
  sort_order: number;
  subscribers_count?: number;
}

export interface EffectivePermissions {
  is_admin: boolean;
  subscription_active: boolean;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_export: boolean;
  can_manage_colors: boolean;
  can_manage_technicians: boolean;
  max_ecus: number | null;
  ecus_used: number;
  remaining_ecus: number | null;
  max_technicians: number | null;
  technicians_used: number;
}

export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  plan_id: number | null;
  subscription_status: SubscriptionStatus;
  subscription_expires_at: string | null;
  parent_subscriber_id: number | null;
  parent_subscriber_name: string | null;
  can_create: boolean;
  can_edit: boolean;
  can_export: boolean;
  notes: string;
  created_at: string;
  plan: SubscriptionPlan | null;
  effective_owner_id: number;
  permissions: EffectivePermissions;
}

export interface AdminUserRow {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  plan_id: number | null;
  subscription_status: SubscriptionStatus;
  subscription_expires_at: string | null;
  parent_subscriber_id: number | null;
  parent_subscriber_name: string | null;
  can_create: boolean;
  can_edit: boolean;
  can_export: boolean;
  notes: string;
  created_at: string;
  plan_name: string | null;
  plan_code: string | null;
  plan_price_usd: number | null;
  plan_max_ecus: number | null;
  ecus_count: number;
  technicians_count: number;
}

export interface AdminOverview {
  total_users: number;
  total_admins: number;
  total_subscribers: number;
  active_subscribers: number;
  total_technicians: number;
  total_ecus: number;
  estimated_mrr_usd: number;
}

export interface AdminVehicleRow {
  id: number;
  make: string;
  model: string;
  year: number;
  engine: string;
  ecu_code: string;
  validation_status: ValidationStatus;
  owner_id: number | null;
  owner_name: string | null;
  owner_email: string | null;
  owner_role: UserRole | null;
  is_public_catalog: boolean;
  ecu_connector_count: number;
  updated_at: string;
}

export interface TechnicianRow {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_export: boolean;
  notes: string;
  created_at: string;
}

export type PinTypeKey = string;

export interface PinTypeDefinition {
  id: number;
  key: string;
  label: string;
  short_label: string;
  voltage_hint: string;
  color_hex: string;
  is_dark_surface: boolean;
  is_system: boolean;
  sort_order: number;
}

export interface WireColorDefinition {
  id: number;
  code: string;
  name: string;
  primary_hex: string;
  stripe_hex: string;
  sort_order: number;
}

export interface WireColorTranslation {
  id: number;
  source_term: string;
  target_code: string;
  notes: string;
}

export type ShellColorKey =
  | 'blue'
  | 'red'
  | 'black'
  | 'gray'
  | 'green'
  | 'white'
  | 'yellow'
  | 'brown';

export type NumberingType = 'numeric' | 'alpha' | 'alphanumeric';
export type NumberingDirection = 'row_ltr' | 'row_rtl' | 'col_ttb';
export type ValidationStatus = 'validado' | 'en_progreso' | 'borrador';

export interface VehicleSummary {
  id: number;
  make: string;
  model: string;
  year: number;
  engine: string;
  ecu_code: string;
  validation_status: ValidationStatus;
  notes: string;
  created_at: string;
  updated_at: string;
  owner_id?: number | null;
  owner_name?: string | null;
  is_public_catalog?: boolean;
  can_edit_this?: boolean;
  ecu_connector_count?: number;
  component_connector_count?: number;
  configured_pins_count?: number;
  validated_pins_count?: number;
}

export interface EcuPin {
  id: number;
  ecu_connector_id: number;
  row_index: number;
  col_index: number;
  pin_label: string;
  pin_type: PinTypeKey;
  category: string;
  subcategory: string;
  function_label: string;
  wire_color: string;
  voltage_note: string;
  circuit_code: string;
  notes: string;
  validated: boolean;
}

export interface EcuConnector {
  id: number;
  vehicle_id: number;
  name: string;
  code: string;
  shell_color: ShellColorKey;
  rows: number;
  cols: number;
  numbering_type: NumberingType;
  numbering_direction: NumberingDirection;
  sort_order: number;
  notes: string;
  validated: boolean;
  pins: EcuPin[];
}

export interface ComponentPin {
  id: number;
  component_connector_id: number;
  row_index: number;
  col_index: number;
  pin_label: string;
  ecu_pin_id: number | null;
  pin_type: PinTypeKey;
  function_label: string;
  wire_color: string;
  voltage_note: string;
  notes: string;
}

export interface ComponentConnector {
  id: number;
  vehicle_id: number;
  name: string;
  code: string;
  accent_color: string;
  rows: number;
  cols: number;
  numbering_type: 'alpha' | 'numeric';
  notes: string;
  sort_order: number;
  validated: boolean;
  pins: ComponentPin[];
}

export interface VehicleDetail extends VehicleSummary {
  ecu_connectors: EcuConnector[];
  component_connectors: ComponentConnector[];
}

/**
 * Unified highlight state for illuminating pins across all ECU connectors
 * by Component Connector, Category/Subcategory, Circuit Code, or Search query.
 */
export interface ActiveGroupHighlight {
  mode: 'component' | 'category' | 'circuit' | 'search';
  title: string;
  subtitle?: string;
  accentColor: string;
  /** Map of ecu_pin_id -> short badge text shown on illuminated ECU cell */
  pinBadges: Map<number, string>;
}

export interface CopiedPinData {
  sourceLabel: string;
  pin_type: PinTypeKey;
  category: string;
  subcategory: string;
  function_label: string;
  wire_color: string;
  voltage_note: string;
  circuit_code: string;
  notes: string;
  validated: boolean;
}
