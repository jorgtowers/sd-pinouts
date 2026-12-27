import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowLeftRight,
  Cable,
  Car,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Cpu,
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  Globe,
  GripVertical,
  Layers,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api, getAuthToken, setAuthToken } from './api/client';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthScreen } from './components/AuthScreen';
import { BasicReportModal } from './components/BasicReportModal';
import { ComponentConnectorModal } from './components/ComponentConnectorModal';
import { ConnectorsDrawer } from './components/ConnectorsDrawer';
import { EcuCatalogView } from './components/EcuCatalogView';
import { EcuConnectorModal } from './components/EcuConnectorModal';
import { EcuGrid, type CellDensity } from './components/EcuGrid';
import { ExcelImportModal } from './components/ExcelImportModal';
import { PinColorsModal, type ColorModalTab } from './components/PinColorsModal';
import { PinEditorDrawer } from './components/PinEditorDrawer';
import { type ExplorerTab } from './components/PinExplorerPanel';
import { Sidebar } from './components/Sidebar';
import { UserDashboard } from './components/UserDashboard';
import { VehicleModal } from './components/VehicleModal';
import { WiringDiagramModal } from './components/WiringDiagramModal';
import {
  VALIDATION_STATUS_META,
  buildPinTypeMeta,
  getPinTypeMeta,
  type PinTypeMeta,
} from './constants/pinTypes';
import type {
  ActiveGroupHighlight,
  AuthUser,
  ComponentConnector,
  CopiedPinData,
  EcuConnector,
  EcuPin,
  PinTypeDefinition,
  PinTypeKey,
  VehicleDetail,
  VehicleSummary,
  WireColorDefinition,
  WireColorTranslation,
} from './types';
import { downloadPng, downloadSvg } from './utils/exportDiagram';

function normalizeText(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function App() {
  // Authentication & Navigation View
  const [authChecking, setAuthChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [activeView, setActiveView] = useState<'workspace' | 'catalog' | 'user_panel' | 'admin_panel'>(
    'workspace'
  );
  const [pendingAdminRequests, setPendingAdminRequests] = useState(0);

  // Workspace Data
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null>(null);
  const [vehicleDetail, setVehicleDetail] = useState<VehicleDetail | null>(null);
  const [pinTypeDefs, setPinTypeDefs] = useState<PinTypeDefinition[]>([]);
  const [wireColors, setWireColors] = useState<WireColorDefinition[]>([]);
  const [wireTranslations, setWireTranslations] = useState<WireColorTranslation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // View controls
  const [mirrored, setMirrored] = useState(false);
  const [density, setDensity] = useState<CellDensity>('compact');
  const [visibleEcuTab, setVisibleEcuTab] = useState<'ALL' | number>('ALL');
  const [activeTypeFilter, setActiveTypeFilter] = useState<PinTypeKey | null>(null);
  const [brushType, setBrushType] = useState<PinTypeKey | null>(null);

  // Copy / Paste Pin clipboard
  const [copiedPin, setCopiedPin] = useState<CopiedPinData | null>(null);
  const [pasteModeActive, setPasteModeActive] = useState(false);

  // Explorer / Grouping / Illuminating controls
  const [explorerTab, setExplorerTab] = useState<ExplorerTab>('connectors');
  const [activeComponentId, setActiveComponentId] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(null);
  const [selectedCircuit, setSelectedCircuit] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Selected ECU pin for drawer
  const [selectedPinId, setSelectedPinId] = useState<number | null>(null);

  // Modals
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleSummary | null>(null);

  const [ecuModalOpen, setEcuModalOpen] = useState(false);
  const [editingEcuConnector, setEditingEcuConnector] = useState<EcuConnector | null>(null);

  const [compModalOpen, setCompModalOpen] = useState(false);
  const [editingComponent, setEditingComponent] = useState<ComponentConnector | null>(null);

  const [colorsModalOpen, setColorsModalOpen] = useState(false);
  const [colorsModalTab, setColorsModalTab] = useState<ColorModalTab>('pin_types');
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [wiringModalOpen, setWiringModalOpen] = useState(false);
  const [basicReportOpen, setBasicReportOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [connectorsDrawerOpen, setConnectorsDrawerOpen] = useState(false);

  // Export menu & Toast
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Drag & Drop state for ECU connector tabs
  const [draggedEcuId, setDraggedEcuId] = useState<number | null>(null);
  const [dragOverEcuId, setDragOverEcuId] = useState<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }, []);

  // Auth Bootstrap
  const refreshSession = useCallback(async () => {
    try {
      const me = await api.getMe();
      setCurrentUser(me);
    } catch {
      setAuthToken(null);
      setCurrentUser(null);
    }
  }, []);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }
    api
      .getMe()
      .then((me) => setCurrentUser(me))
      .catch(() => {
        setAuthToken(null);
        setCurrentUser(null);
      })
      .finally(() => setAuthChecking(false));
  }, []);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setAuthToken(null);
    setCurrentUser(null);
    setVehicles([]);
    setVehicleDetail(null);
    setSelectedVehicleId(null);
    setActiveView('workspace');
    setCopiedPin(null);
    setPasteModeActive(false);
    setBrushType(null);
  };

  const pinTypes = useMemo<PinTypeMeta[]>(
    () => pinTypeDefs.map(buildPinTypeMeta),
    [pinTypeDefs]
  );

  const pinTypeMap = useMemo(() => {
    const map = new Map<string, PinTypeMeta>();
    for (const meta of pinTypes) map.set(meta.key, meta);
    return map;
  }, [pinTypes]);

  const wireColorMap = useMemo(() => {
    const map = new Map<string, WireColorDefinition>();
    for (const wc of wireColors) map.set(wc.code.toUpperCase(), wc);
    return map;
  }, [wireColors]);

  const loadPinTypes = useCallback(async () => {
    try {
      const list = await api.listPinTypes();
      setPinTypeDefs(list);
    } catch (err) {
      console.error('Error cargando paleta de colores:', err);
    }
  }, []);

  const loadWireColors = useCallback(async () => {
    try {
      const [list, trans] = await Promise.all([
        api.listWireColors(),
        api.listWireColorTranslations(),
      ]);
      setWireColors(list);
      setWireTranslations(trans);
    } catch (err) {
      console.error('Error cargando colores de cables:', err);
    }
  }, []);

  const loadVehicles = useCallback(async (selectId?: number) => {
    setLoading(true);
    try {
      const list = await api.listVehicles();
      setVehicles(list);
      if (selectId) {
        setSelectedVehicleId(selectId);
      } else if (list.length > 0) {
        setSelectedVehicleId((prev) =>
          prev && list.some((v) => v.id === prev) ? prev : list[0].id
        );
      } else {
        setSelectedVehicleId(null);
        setVehicleDetail(null);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error conectando con el servidor');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadVehicleDetail = useCallback(async (id: number) => {
    try {
      const detail = await api.getVehicle(id);
      setVehicleDetail(detail);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando vehículo');
    }
  }, []);

  const loadAdminPendingCount = useCallback(async () => {
    try {
      const ov = await api.getAdminOverview();
      setPendingAdminRequests(ov.pending_ecu_requests ?? 0);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    loadPinTypes();
    loadWireColors();
    loadVehicles();
    if (currentUser.role === 'admin') {
      loadAdminPendingCount();
    } else {
      setPendingAdminRequests(0);
    }
  }, [currentUser?.id, currentUser?.role, loadPinTypes, loadWireColors, loadVehicles, loadAdminPendingCount]);

  useEffect(() => {
    if (currentUser && selectedVehicleId !== null) {
      loadVehicleDetail(selectedVehicleId);
      setActiveComponentId(null);
      setSelectedCategory(null);
      setSelectedSubcategory(null);
      setSelectedCircuit(null);
      setSearchQuery('');
      setSelectedPinId(null);
      setVisibleEcuTab('ALL');
      setPasteModeActive(false);
      setBrushType(null);
    }
  }, [currentUser?.id, selectedVehicleId, loadVehicleDetail]);

  const clearAllHighlights = useCallback(() => {
    setActiveComponentId(null);
    setSelectedCategory(null);
    setSelectedSubcategory(null);
    setSelectedCircuit(null);
    setSearchQuery('');
  }, []);

  const canEditThisVehicle = Boolean(vehicleDetail?.can_edit_this);
  const canExport = Boolean(currentUser?.permissions.can_export);
  const canPrint = Boolean(currentUser?.permissions.can_print);
  const canCreate = Boolean(currentUser?.permissions.can_create);
  const canClone = Boolean(currentUser?.permissions.can_clone);
  const canManageColors = Boolean(currentUser?.permissions.can_manage_colors);
  // En pantalla TODOS ven la interfaz normal a colores; estos flags controlan reportes e impresión por nivel
  const canPrintColors = Boolean(currentUser?.permissions.can_view_colors);
  const canPrintConnectors = Boolean(currentUser?.permissions.can_view_connectors);
  const canViewWiringDiagram = Boolean(currentUser?.permissions.can_view_wiring_diagram);
  const printTierClass = !canPrint
    ? 'print-tier-none'
    : !canPrintColors
      ? 'print-tier-bw'
      : canExport
        ? 'print-tier-full'
        : 'print-tier-color';

  const activeComponent = useMemo(() => {
    if (!vehicleDetail || activeComponentId === null) return null;
    return vehicleDetail.component_connectors.find((c) => c.id === activeComponentId) ?? null;
  }, [vehicleDetail, activeComponentId]);

  const existingCategoriesMap = useMemo(() => {
    const map: Record<string, Set<string>> = {};
    if (!vehicleDetail) return {};
    for (const conn of vehicleDetail.ecu_connectors) {
      for (const pin of conn.pins) {
        const cat = pin.category?.trim();
        if (!cat) continue;
        if (!map[cat]) map[cat] = new Set();
        const sub = pin.subcategory?.trim();
        if (sub) map[cat].add(sub);
      }
    }
    const result: Record<string, string[]> = {};
    for (const [k, set] of Object.entries(map)) {
      result[k] = Array.from(set).sort((a, b) => a.localeCompare(b));
    }
    return result;
  }, [vehicleDetail]);

  const activeHighlight = useMemo<ActiveGroupHighlight | null>(() => {
    if (!vehicleDetail) return null;

    const trimmedSearch = searchQuery.trim();
    if (trimmedSearch) {
      const q = normalizeText(trimmedSearch);
      const badges = new Map<number, string>();

      const compNamesByPin = new Map<number, string>();
      for (const comp of vehicleDetail.component_connectors) {
        for (const cp of comp.pins) {
          if (cp.ecu_pin_id) {
            const prev = compNamesByPin.get(cp.ecu_pin_id) ?? '';
            compNamesByPin.set(cp.ecu_pin_id, `${prev} ${comp.code} ${comp.name}`);
          }
        }
      }

      for (const conn of vehicleDetail.ecu_connectors) {
        for (const pin of conn.pins) {
          const typeMeta = getPinTypeMeta(pin.pin_type, pinTypeMap);
          const haystack = normalizeText(
            [
              pin.pin_label,
              pin.category,
              pin.subcategory,
              pin.function_label,
              pin.circuit_code,
              pin.wire_color,
              pin.voltage_note,
              pin.notes,
              typeMeta.label,
              compNamesByPin.get(pin.id) ?? '',
            ].join(' ')
          );
          if (haystack.includes(q)) {
            badges.set(
              pin.id,
              pin.subcategory?.slice(0, 6) ||
                pin.category?.slice(0, 6) ||
                pin.circuit_code?.replace(/^CKT\s*/i, '') ||
                typeMeta.shortLabel
            );
          }
        }
      }

      return {
        mode: 'search',
        title: `Búsqueda: "${trimmedSearch}"`,
        subtitle: 'Coincidencias por categoría, subcategoría, circuito, función, cable o conector',
        accentColor: '#EA580C',
        pinBadges: badges,
      };
    }

    if (activeComponent) {
      const badges = new Map<number, string>();
      for (const cp of activeComponent.pins) {
        if (cp.ecu_pin_id) {
          badges.set(cp.ecu_pin_id, `${activeComponent.code}-${cp.pin_label}`);
        }
      }
      return {
        mode: 'component',
        title: `${activeComponent.code} · ${activeComponent.name}`,
        accentColor: activeComponent.accent_color,
        pinBadges: badges,
      };
    }

    if (selectedCategory) {
      const badges = new Map<number, string>();
      for (const conn of vehicleDetail.ecu_connectors) {
        for (const pin of conn.pins) {
          if (pin.category?.trim() !== selectedCategory) continue;
          if (selectedSubcategory && pin.subcategory?.trim() !== selectedSubcategory) continue;
          const badge =
            pin.subcategory?.trim().slice(0, 6) ||
            pin.category?.trim().slice(0, 6) ||
            'CAT';
          badges.set(pin.id, badge);
        }
      }
      return {
        mode: 'category',
        title: selectedSubcategory
          ? `${selectedCategory} › ${selectedSubcategory}`
          : `Categoría: ${selectedCategory}`,
        subtitle: selectedSubcategory
          ? `Todos los pines de la subcategoría "${selectedSubcategory}" en esta ECU`
          : `Todos los pines agrupados bajo "${selectedCategory}" en esta ECU`,
        accentColor: '#4F46E5',
        pinBadges: badges,
      };
    }

    if (selectedCircuit) {
      const badges = new Map<number, string>();
      for (const conn of vehicleDetail.ecu_connectors) {
        for (const pin of conn.pins) {
          if (pin.circuit_code?.trim() === selectedCircuit) {
            badges.set(pin.id, selectedCircuit.replace(/^CKT\s*/i, '') || 'CKT');
          }
        }
      }
      return {
        mode: 'circuit',
        title: `Circuito ${selectedCircuit}`,
        subtitle: `Pines de la ECU que comparten el circuito ${selectedCircuit}`,
        accentColor: '#0D9488',
        pinBadges: badges,
      };
    }

    return null;
  }, [
    vehicleDetail,
    searchQuery,
    activeComponent,
    selectedCategory,
    selectedSubcategory,
    selectedCircuit,
    pinTypeMap,
  ]);

  const visibleEcuConnectors = useMemo(() => {
    if (!vehicleDetail) return [];
    if (visibleEcuTab === 'ALL') return vehicleDetail.ecu_connectors;
    return vehicleDetail.ecu_connectors.filter((c) => c.id === visibleEcuTab);
  }, [vehicleDetail, visibleEcuTab]);

  const selectedPinInfo = useMemo(() => {
    if (!vehicleDetail || selectedPinId === null) return null;
    for (const conn of vehicleDetail.ecu_connectors) {
      const pin = conn.pins.find((p) => p.id === selectedPinId);
      if (pin) return { connector: conn, pin };
    }
    return null;
  }, [vehicleDetail, selectedPinId]);

  const linkedComponentsForSelectedPin = useMemo(() => {
    if (!vehicleDetail || !selectedPinInfo) return [];
    const results: Array<{ component: ComponentConnector; compPinLabel: string }> = [];
    for (const comp of vehicleDetail.component_connectors) {
      for (const cp of comp.pins) {
        if (cp.ecu_pin_id === selectedPinInfo.pin.id) {
          results.push({ component: comp, compPinLabel: cp.pin_label });
        }
      }
    }
    return results;
  }, [vehicleDetail, selectedPinInfo]);

  const handleOpenCreateVehicle = () => {
    if (!currentUser) return;
    const { permissions } = currentUser;
    if (!permissions.can_create) {
      showToast('Tu cuenta no tiene permiso para crear ECUs. Revisa tu suscripción.');
      setActiveView('user_panel');
      return;
    }
    if (permissions.max_ecus !== null && permissions.ecus_used >= permissions.max_ecus) {
      showToast(
        `Alcanzaste el límite de ${permissions.max_ecus} ECUs de tu plan. Actualiza tu suscripción.`
      );
      setActiveView('user_panel');
      return;
    }
    setEditingVehicle(null);
    setVehicleModalOpen(true);
  };

  const handleCopyPin = useCallback(
    (data: CopiedPinData, activatePasteMode = false) => {
      setCopiedPin(data);
      if (activatePasteMode) {
        setBrushType(null);
        setPasteModeActive(true);
        setSelectedPinId(null);
        showToast(`Modo pegado rápido activo (${data.sourceLabel}) — haz clic en los pines destino`);
      } else {
        showToast(`Información copiada de ${data.sourceLabel}`);
      }
    },
    [showToast]
  );

  const handlePinClick = async (pin: EcuPin) => {
    if (canEditThisVehicle && pasteModeActive && copiedPin) {
      try {
        const updated = await api.updateEcuPin(pin.id, {
          pin_type: copiedPin.pin_type,
          category: copiedPin.category,
          subcategory: copiedPin.subcategory,
          function_label: copiedPin.function_label,
          wire_color: copiedPin.wire_color,
          voltage_note: copiedPin.voltage_note,
          circuit_code: copiedPin.circuit_code,
          notes: copiedPin.notes,
          validated: copiedPin.validated,
        });
        setVehicleDetail((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            ecu_connectors: prev.ecu_connectors.map((c) =>
              c.id === updated.ecu_connector_id
                ? { ...c, pins: c.pins.map((p) => (p.id === updated.id ? updated : p)) }
                : c
            ),
          };
        });
        showToast(`Pegado en Pin ${updated.pin_label}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error pegando información en el pin');
      }
      return;
    }

    if (canEditThisVehicle && brushType) {
      const meta = getPinTypeMeta(brushType, pinTypeMap);
      try {
        const updated = await api.updateEcuPin(pin.id, {
          pin_type: brushType,
          voltage_note:
            pin.voltage_note ||
            (meta.voltageHint && meta.voltageHint !== '-' ? meta.voltageHint : ''),
        });
        setVehicleDetail((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            ecu_connectors: prev.ecu_connectors.map((c) =>
              c.id === updated.ecu_connector_id
                ? { ...c, pins: c.pins.map((p) => (p.id === updated.id ? updated : p)) }
                : c
            ),
          };
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error actualizando pin');
      }
      return;
    }

    setSelectedPinId(pin.id);
  };

  const handleSavePin = async (pinId: number, updates: Partial<EcuPin>) => {
    const updated = await api.updateEcuPin(pinId, updates);
    setVehicleDetail((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ecu_connectors: prev.ecu_connectors.map((c) =>
          c.id === updated.ecu_connector_id
            ? { ...c, pins: c.pins.map((p) => (p.id === updated.id ? updated : p)) }
            : c
        ),
      };
    });
    showToast(`Pin ${updated.pin_label} guardado`);
    setSelectedPinId(null);
  };

  const handleClearPin = async (pinId: number) => {
    const updated = await api.clearEcuPin(pinId);
    setVehicleDetail((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ecu_connectors: prev.ecu_connectors.map((c) =>
          c.id === updated.ecu_connector_id
            ? { ...c, pins: c.pins.map((p) => (p.id === updated.id ? updated : p)) }
            : c
        ),
      };
    });
    showToast(`Pin ${updated.pin_label} limpiado`);
  };

  const handleToggleEcuConnectorValidated = useCallback(
    async (conn: EcuConnector) => {
      if (!vehicleDetail) return;
      const next = !conn.validated;
      try {
        await api.updateEcuConnector(conn.id, { validated: next });
        setVehicleDetail((prev) =>
          prev
            ? {
                ...prev,
                ecu_connectors: prev.ecu_connectors.map((c) =>
                  c.id === conn.id ? { ...c, validated: next } : c
                ),
              }
            : prev
        );
        showToast(
          next
            ? `Conector ${conn.code} marcado como validado`
            : `Conector ${conn.code} marcado como sin validar`
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error actualizando estado del conector');
      }
    },
    [vehicleDetail, showToast]
  );

  const handleToggleComponentValidated = useCallback(
    async (comp: ComponentConnector) => {
      if (!vehicleDetail) return;
      const next = !comp.validated;
      try {
        await api.updateComponentConnector(comp.id, { validated: next });
        setVehicleDetail((prev) =>
          prev
            ? {
                ...prev,
                component_connectors: prev.component_connectors.map((c) =>
                  c.id === comp.id ? { ...c, validated: next } : c
                ),
              }
            : prev
        );
        showToast(
          next
            ? `Conector ${comp.code} marcado como validado`
            : `Conector ${comp.code} marcado como sin validar`
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error actualizando estado del conector');
      }
    },
    [vehicleDetail, showToast]
  );

  // Reorder ECU Connectors (Drag & Drop, Up/Down arrows, or Natural Code Sort C1 -> C4)
  const handleReorderEcuConnectors = useCallback(
    async (orderedIds: number[], message = 'Orden de conectores de ECU guardado') => {
      if (!vehicleDetail) return;
      const byId = new Map(vehicleDetail.ecu_connectors.map((c) => [c.id, c]));
      const reordered = orderedIds
        .map((id, idx) => {
          const item = byId.get(id);
          return item ? { ...item, sort_order: idx } : null;
        })
        .filter((x): x is EcuConnector => x !== null);

      setVehicleDetail((prev) => (prev ? { ...prev, ecu_connectors: reordered } : prev));
      try {
        await api.reorderEcuConnectors(vehicleDetail.id, orderedIds);
        showToast(message);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error guardando el orden');
        loadVehicleDetail(vehicleDetail.id);
      }
    },
    [vehicleDetail, showToast, loadVehicleDetail]
  );

  const handleMoveEcuConnector = useCallback(
    (connectorId: number, delta: -1 | 1) => {
      if (!vehicleDetail) return;
      const ids = vehicleDetail.ecu_connectors.map((c) => c.id);
      const idx = ids.indexOf(connectorId);
      const target = idx + delta;
      if (idx === -1 || target < 0 || target >= ids.length) return;
      [ids[idx], ids[target]] = [ids[target], ids[idx]];
      handleReorderEcuConnectors(ids);
    },
    [vehicleDetail, handleReorderEcuConnectors]
  );

  const handleSortEcuConnectorsByCode = useCallback(() => {
    if (!vehicleDetail) return;
    const sorted = [...vehicleDetail.ecu_connectors].sort((a, b) =>
      a.code.localeCompare(b.code, 'es', { numeric: true, sensitivity: 'base' }) ||
      a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' })
    );
    handleReorderEcuConnectors(
      sorted.map((c) => c.id),
      'Conectores de ECU ordenados por código'
    );
  }, [vehicleDetail, handleReorderEcuConnectors]);

  // Reorder Component / Sensor Connectors (Drag & Drop or A-Z Natural Code Sort)
  const handleReorderComponentConnectors = useCallback(
    async (orderedIds: number[], message = 'Orden de conectores de sensores guardado') => {
      if (!vehicleDetail) return;
      const byId = new Map(vehicleDetail.component_connectors.map((c) => [c.id, c]));
      const reordered = orderedIds
        .map((id, idx) => {
          const item = byId.get(id);
          return item ? { ...item, sort_order: idx } : null;
        })
        .filter((x): x is ComponentConnector => x !== null);

      setVehicleDetail((prev) => (prev ? { ...prev, component_connectors: reordered } : prev));
      try {
        await api.reorderComponentConnectors(vehicleDetail.id, orderedIds);
        showToast(message);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error guardando el orden');
        loadVehicleDetail(vehicleDetail.id);
      }
    },
    [vehicleDetail, showToast, loadVehicleDetail]
  );

  const handleSortComponentConnectorsByCode = useCallback(() => {
    if (!vehicleDetail) return;
    const sorted = [...vehicleDetail.component_connectors].sort((a, b) =>
      a.code.localeCompare(b.code, 'es', { numeric: true, sensitivity: 'base' }) ||
      a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' })
    );
    handleReorderComponentConnectors(
      sorted.map((c) => c.id),
      'Conectores de sensores ordenados por código'
    );
  }, [vehicleDetail, handleReorderComponentConnectors]);

  const handleExport = async (format: 'png' | 'svg', includeBothViews: boolean) => {
    if (!vehicleDetail) return;
    if (!canExport) {
      setExportMenuOpen(false);
      showToast('Las descargas no están habilitadas para tu cuenta o suscripción.');
      setActiveView('user_panel');
      return;
    }
    setExportMenuOpen(false);
    const slug = `${vehicleDetail.make}-${vehicleDetail.model}-${vehicleDetail.year}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const suffix = activeHighlight
      ? `-${normalizeText(activeHighlight.title).replace(/[^a-z0-9]+/g, '-').slice(0, 28)}`
      : includeBothViews
        ? '-ecu-y-espejo'
        : mirrored
          ? '-espejo'
          : '-ecu';
    const filename = `pinout-${slug}${suffix}.${format}`;
    const opts = {
      vehicle: vehicleDetail,
      connectors: visibleEcuConnectors,
      pinTypes,
      pinTypeMap,
      mirrored,
      includeBothViews,
      activeComponent: activeHighlight?.mode === 'component' ? activeComponent : null,
      activeHighlight,
    };

    try {
      if (format === 'svg') {
        downloadSvg(opts, filename);
      } else {
        await downloadPng(opts, filename);
      }
      showToast(`Imagen descargada: ${filename}`);
    } catch {
      showToast('Error al generar la imagen');
    }
  };

  // Auth loading or Login/Register screen
  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Verificando sesión...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthScreen
        onAuthenticated={(user) => {
          setCurrentUser(user);
          setActiveView('workspace');
        }}
      />
    );
  }

  return (
    <div className={`app-shell-root min-h-screen flex bg-slate-50 text-slate-900 ${printTierClass}`}>
      <Sidebar
        currentUser={currentUser}
        activeView={activeView}
        vehicles={vehicles}
        selectedVehicleId={selectedVehicleId}
        pendingAdminRequests={pendingAdminRequests}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onSelectVehicle={(id) => {
          setSelectedVehicleId(id);
          setActiveView('workspace');
        }}
        onCreateVehicle={handleOpenCreateVehicle}
        onOpenCatalog={() => setActiveView('catalog')}
        onOpenUserPanel={() => setActiveView('user_panel')}
        onOpenAdminPanel={() => setActiveView('admin_panel')}
        onLogout={handleLogout}
      />

      {/* VIEW: ADMIN CONTROL PANEL */}
      {activeView === 'admin_panel' && currentUser.role === 'admin' ? (
        <AdminDashboard
          currentUser={currentUser}
          onBack={() => {
            setActiveView('workspace');
            loadVehicles(selectedVehicleId ?? undefined);
            loadAdminPendingCount();
          }}
          onOpenVehicle={(id) => {
            setSelectedVehicleId(id);
            setActiveView('workspace');
            loadVehicles(id);
            loadAdminPendingCount();
          }}
          onRefreshSession={refreshSession}
          onToast={showToast}
        />
      ) : activeView === 'catalog' && currentUser.role !== 'admin' ? (
        /* VIEW: SUBSCRIBER ECU CATALOG & REQUESTS */
        <EcuCatalogView
          user={currentUser}
          onBack={() => {
            setActiveView('workspace');
            loadVehicles(selectedVehicleId ?? undefined);
          }}
          onOpenVehicle={(id) => {
            setSelectedVehicleId(id);
            setActiveView('workspace');
            loadVehicles(id);
          }}
          onOpenUserPanel={() => setActiveView('user_panel')}
          onRefreshSession={async () => {
            await refreshSession();
            await loadVehicles(selectedVehicleId ?? undefined);
          }}
          onToast={showToast}
        />
      ) : activeView === 'user_panel' ? (
        /* VIEW: USER / SUBSCRIPTION PANEL */
        <UserDashboard
          user={currentUser}
          onBack={() => {
            setActiveView('workspace');
            loadVehicles(selectedVehicleId ?? undefined);
          }}
          onUserUpdated={(u) => setCurrentUser(u)}
          onToast={showToast}
        />
      ) : (
        /* VIEW: MAIN ECU WORKSPACE */
        <main className="flex-1 min-w-0 flex flex-col">
          {loading && !vehicleDetail ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
              Cargando documentación de ECUs...
            </div>
          ) : error ? (
            <div className="m-8 p-6 rounded-2xl bg-red-50 border border-red-200 text-red-800 max-w-xl">
              <h2 className="text-sm font-bold">Error de conexión con la API</h2>
              <p className="text-xs mt-1">{error}</p>
              <button
                type="button"
                onClick={() => loadVehicles()}
                className="mt-3 px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-medium cursor-pointer"
              >
                Reintentar
              </button>
            </div>
          ) : !vehicleDetail ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
              <Car className="w-12 h-12 text-slate-300 mb-3" />
              <h2 className="text-base font-bold text-slate-800">
                {canCreate
                  ? 'Comienza documentando tu primer vehículo'
                  : 'Aún no tienes ECUs aprobadas en tu listado'}
              </h2>
              <p className="text-xs text-slate-500 mt-1 max-w-md">
                {canCreate
                  ? 'Agrega marca, modelo y año para diseñar los conectores de la ECU, su versión espejo y los conectores de sensores.'
                  : 'Explora el Catálogo Global y solicita las ECUs que necesites. En cuanto el administrador las apruebe aparecerán aquí.'}
              </p>
              {canCreate ? (
                <button
                  type="button"
                  onClick={handleOpenCreateVehicle}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Registrar vehículo
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveView('catalog')}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                >
                  <Globe className="w-4 h-4" />
                  Explorar Catálogo y Solicitar ECUs
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Top Vehicle Header Bar */}
              <header className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-20">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-lg font-bold tracking-tight text-slate-900">
                        {vehicleDetail.make} {vehicleDetail.model}{' '}
                        <span className="font-mono-tech text-slate-500 font-semibold">
                          {vehicleDetail.year}
                        </span>
                      </h2>

                      {(() => {
                        const sm =
                          VALIDATION_STATUS_META[vehicleDetail.validation_status] ??
                          VALIDATION_STATUS_META.en_progreso;
                        return (
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${sm.bg} ${sm.text}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${sm.dot}`} />
                            {sm.label}
                          </span>
                        );
                      })()}

                      {currentUser.role === 'admin' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.updateVehicleVisibility(
                              vehicleDetail.id,
                              !vehicleDetail.is_public_catalog
                            );
                            showToast(
                              !vehicleDetail.is_public_catalog
                                ? 'ECU publicada en Catálogo Global'
                                : 'ECU cambiada a No pública (privada)'
                            );
                            await Promise.all([
                              loadVehicleDetail(vehicleDetail.id),
                              loadVehicles(vehicleDetail.id),
                            ]);
                          }}
                          title="Clic para cambiar entre Catálogo Global y No pública"
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border cursor-pointer ${
                            vehicleDetail.is_public_catalog
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          {vehicleDetail.is_public_catalog ? (
                            <>
                              <Globe className="w-3 h-3" /> Catálogo Global
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3" /> No pública
                            </>
                          )}
                        </button>
                      )}

                      {!canEditThisVehicle && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                          <Lock className="w-3 h-3" />
                          Solo lectura
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 flex-wrap">
                      {vehicleDetail.engine && <span>{vehicleDetail.engine}</span>}
                      {vehicleDetail.ecu_code && (
                        <span className="font-mono-tech text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                          {vehicleDetail.ecu_code}
                        </span>
                      )}

                      {canEditThisVehicle && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingVehicle(vehicleDetail);
                              setVehicleModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-900 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" /> Editar ficha
                          </button>
                          {canClone && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const cloned = await api.cloneVehicle(vehicleDetail.id);
                                  showToast('ECU clonada como borrador privado');
                                  await loadVehicles(cloned.id);
                                } catch (err) {
                                  showToast(
                                    err instanceof Error ? err.message : 'No se pudo clonar la ECU'
                                  );
                                }
                              }}
                              className="inline-flex items-center gap-1 text-slate-400 hover:text-emerald-700 cursor-pointer"
                            >
                              <CopyPlus className="w-3 h-3" /> Clonar ECU
                            </button>
                          )}
                          {currentUser.permissions.can_delete && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (
                                  !window.confirm(
                                    `¿Eliminar ${vehicleDetail.make} ${vehicleDetail.model} ${vehicleDetail.year} y todos sus conectores?`
                                  )
                                )
                                  return;
                                await api.deleteVehicle(vehicleDetail.id);
                                showToast('Vehículo eliminado');
                                await refreshSession();
                                await loadVehicles();
                              }}
                              className="inline-flex items-center gap-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> Eliminar
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Primary Toolbar: Connectors Drawer Toggle, Mirror Toggle, Zoom, Report, Export */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setConnectorsDrawerOpen((o) => !o)}
                      title={
                        connectorsDrawerOpen
                          ? 'Cerrar panel lateral de conectores'
                          : 'Abrir panel lateral de conectores y explorador'
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer shadow-2xs print:hidden ${
                        connectorsDrawerOpen
                          ? 'bg-sky-600 text-white border-sky-700 hover:bg-sky-700'
                          : activeHighlight || activeTypeFilter || brushType
                            ? 'bg-sky-50 text-sky-900 border-sky-300 hover:bg-sky-100'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {connectorsDrawerOpen ? (
                        <PanelRightClose className="w-3.5 h-3.5" />
                      ) : (
                        <PanelRightOpen className="w-3.5 h-3.5" />
                      )}
                      Conectores y Colores
                      <span
                        className={`font-mono-tech text-[10px] px-1.5 py-0.2 rounded-md ${
                          connectorsDrawerOpen
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {vehicleDetail.component_connectors.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMirrored((m) => !m)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer shadow-2xs ${
                        mirrored
                          ? 'bg-violet-600 text-white border-violet-700 hover:bg-violet-700'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      {mirrored ? 'Vista Espejo (Conector)' : 'Vista Normal (ECU)'}
                    </button>

                    <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setDensity((d) =>
                            d === 'large' ? 'normal' : d === 'normal' ? 'compact' : 'compact'
                          )
                        }
                        title="Reducir tamaño de celdas"
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-white cursor-pointer"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2 text-[11px] font-medium text-slate-600">
                        {density === 'compact' ? 'Compacto' : density === 'normal' ? 'Medio' : 'Amplio'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDensity((d) =>
                            d === 'compact' ? 'normal' : d === 'normal' ? 'large' : 'large'
                          )
                        }
                        title="Ampliar tamaño de celdas"
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-white cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Report / Print Button (Enforces tier: B/W Basic Report vs Color Report + Connectors) */}
                    <button
                      type="button"
                      onClick={() => setBasicReportOpen(true)}
                      title={
                        canPrintColors
                          ? 'Abrir reporte técnico a colores e imprimir'
                          : 'Abrir reporte básico en Blanco y Negro e imprimir'
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer print:hidden"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {canPrintColors ? 'Reporte Color' : 'Reporte Básico (B/N)'}
                    </button>

                    {/* Classic Color Wiring Diagram Button (Plan Ilimitado / Admin only) */}
                    {canViewWiringDiagram ? (
                      vehicleDetail.component_connectors.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setWiringModalOpen(true)}
                          title="Abrir diagrama clásico de cableado a colores (ECU ↔ Conectores)"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-300 bg-sky-50 text-sky-800 text-xs font-semibold hover:bg-sky-100 transition-colors cursor-pointer print:hidden"
                        >
                          <Cable className="w-3.5 h-3.5" />
                          Diagrama Cableado
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          showToast(
                            'El Diagrama de Cableado interactivo está disponible en el Plan Ilimitado.'
                          );
                          setActiveView('user_panel');
                        }}
                        title="Disponible en el Plan Ilimitado"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-500 text-xs font-semibold hover:bg-slate-200 transition-colors cursor-pointer print:hidden"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Diagrama (Ilimitado)
                      </button>
                    )}

                    {/* Direct Print Button (respects plan print tier: B/W basic vs Color + Connectors vs Full) */}
                    {canPrint && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!canPrintColors) {
                            setBasicReportOpen(true);
                          } else {
                            window.print();
                          }
                        }}
                        title={
                          canPrintColors
                            ? 'Imprimir ficha a colores'
                            : 'Tu Plan Inicial imprime el Reporte Básico en Blanco y Negro'
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer print:hidden"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        {canPrintColors ? 'Imprimir (Color)' : 'Imprimir (B/N)'}
                      </button>
                    )}

                    {/* Excel Template & Bulk Import Button */}
                    {canEditThisVehicle && vehicleDetail.ecu_connectors.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setExcelModalOpen(true)}
                        title="Descargar plantilla Excel (.xlsx) o importar pines masivamente"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 transition-colors cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Excel
                      </button>
                    )}

                    {/* Export Dropdown (Subscription & Permission Gated!) */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          if (!canExport) {
                            showToast(
                              'Tu nivel o suscripción actual no tiene habilitadas las descargas.'
                            );
                            setActiveView('user_panel');
                            return;
                          }
                          setExportMenuOpen((o) => !o);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          canExport
                            ? 'bg-slate-900 text-white hover:bg-slate-800'
                            : 'bg-slate-100 text-slate-500 border border-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        {canExport ? (
                          <Download className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        {canExport ? 'Exportar Imagen' : 'Descarga bloqueada'}
                      </button>

                      {exportMenuOpen && canExport && (
                        <>
                          <div
                            className="fixed inset-0 z-30"
                            onClick={() => setExportMenuOpen(false)}
                          />
                          <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl border border-slate-200 shadow-xl z-40 p-1.5 space-y-1">
                            <button
                              type="button"
                              onClick={() => handleExport('png', false)}
                              className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer"
                            >
                              <FileImage className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                              <div>
                                <div className="text-xs font-semibold text-slate-900">
                                  PNG — Vista actual ({mirrored ? 'Espejo' : 'ECU'})
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {activeHighlight
                                    ? `Incluye pines alumbrados (${activeHighlight.title})`
                                    : 'Tabla de celdas en alta resolución + leyenda'}
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleExport('png', true)}
                              className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer"
                            >
                              <Layers className="w-4 h-4 text-violet-600 mt-0.5 shrink-0" />
                              <div>
                                <div className="text-xs font-semibold text-slate-900">
                                  PNG — Ficha Doble (ECU + Espejo)
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Incluye ambas orientaciones listas para taller
                                </div>
                              </div>
                            </button>

                            <div className="border-t border-slate-100 my-1" />

                            <button
                              type="button"
                              onClick={() => handleExport('svg', true)}
                              className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer"
                            >
                              <Download className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                              <div>
                                <div className="text-xs font-semibold text-slate-900">
                                  SVG Vectorial (ECU + Espejo)
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Zoom infinito ideal para imprimir en grande
                                </div>
                              </div>
                            </button>

                            {vehicleDetail.component_connectors.length > 0 && (
                              <>
                                <div className="border-t border-slate-100 my-1" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExportMenuOpen(false);
                                    setWiringModalOpen(true);
                                  }}
                                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-sky-50 flex items-start gap-2.5 cursor-pointer"
                                >
                                  <Cable className="w-4 h-4 text-sky-600 mt-0.5 shrink-0" />
                                  <div>
                                    <div className="text-xs font-semibold text-slate-900">
                                      Diagrama de Cableado a Colores
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      Líneas ECU ↔ Sensores con colores reales (PNG / SVG)
                                    </div>
                                  </div>
                                </button>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </header>

              {/* Workspace Content */}
              <div
                className={`p-6 space-y-5 max-w-[1750px] w-full mx-auto transition-all duration-200 ${
                  connectorsDrawerOpen ? 'xl:pr-[476px]' : ''
                }`}
              >
                {/* Compact active highlight bar when Connectors Drawer is closed */}
                {activeHighlight && !connectorsDrawerOpen && (
                  <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shadow-2xs print-hide-bw">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: activeHighlight.accentColor }}
                      />
                      <span className="font-semibold text-slate-900">
                        Iluminando: {activeHighlight.title}
                      </span>
                      {activeHighlight.subtitle && (
                        <span className="text-slate-500">· {activeHighlight.subtitle}</span>
                      )}
                      <span className="font-mono-tech text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                        {activeHighlight.pinBadges.size} pines
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 print:hidden">
                      <button
                        type="button"
                        onClick={() => setConnectorsDrawerOpen(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-semibold hover:bg-sky-100 cursor-pointer"
                      >
                        <PanelRightOpen className="w-3 h-3" />
                        Ver detalle
                      </button>
                      <button
                        type="button"
                        onClick={clearAllHighlights}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        Limpiar
                      </button>
                    </div>
                  </div>
                )}

                {/* Compact active color filter pill when Drawer is closed */}
                {activeTypeFilter && !connectorsDrawerOpen && (
                  <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shadow-2xs print:hidden">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className="w-3 h-3 rounded-xs border border-black/15 shrink-0"
                        style={{
                          backgroundColor: getPinTypeMeta(activeTypeFilter, pinTypeMap).solidHex,
                        }}
                      />
                      <span className="font-semibold text-slate-900">
                        Filtrando color: {getPinTypeMeta(activeTypeFilter, pinTypeMap).label}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setExplorerTab('colors');
                          setConnectorsDrawerOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-semibold hover:bg-sky-100 cursor-pointer"
                      >
                        <PanelRightOpen className="w-3 h-3" />
                        Ver colores
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTypeFilter(null)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        Quitar
                      </button>
                    </div>
                  </div>
                )}

                {canEditThisVehicle && brushType && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2 text-xs text-amber-900 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-600" />
                      <span>
                        <strong>Modo pincel rápido activo:</strong> haz clic en cualquier celda de la ECU para asignarle{' '}
                        <strong className="underline">
                          {getPinTypeMeta(brushType, pinTypeMap).label}
                        </strong>
                        . Selecciona otro color en la leyenda para cambiar.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBrushType(null)}
                      className="font-semibold underline cursor-pointer"
                    >
                      Salir del pincel
                    </button>
                  </div>
                )}

                {canEditThisVehicle && copiedPin && (
                  <div
                    className={`rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 border transition-colors ${
                      pasteModeActive
                        ? 'bg-sky-50 border-sky-300 text-sky-950'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-md ${
                          pasteModeActive
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {pasteModeActive ? (
                          <ClipboardPaste className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {pasteModeActive ? 'Pegado rápido activo' : 'Portapapeles'}
                      </span>

                      <span className="font-mono-tech font-bold text-slate-900">
                        {copiedPin.sourceLabel}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-xs border border-black/15"
                        style={{
                          backgroundColor: getPinTypeMeta(copiedPin.pin_type, pinTypeMap).solidHex,
                        }}
                      />
                      <span className="font-medium">
                        {copiedPin.function_label ||
                          getPinTypeMeta(copiedPin.pin_type, pinTypeMap).label}
                      </span>
                      {copiedPin.category && (
                        <span className="text-[11px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded">
                          {copiedPin.category}
                          {copiedPin.subcategory ? ` / ${copiedPin.subcategory}` : ''}
                        </span>
                      )}
                      {copiedPin.wire_color && (
                        <span className="font-mono-tech text-[11px] text-slate-500">
                          ({copiedPin.wire_color})
                        </span>
                      )}
                      {pasteModeActive && (
                        <span className="text-sky-700">
                          — Haz clic en cualquier celda de la ECU para pegar al instante
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPasteModeActive((prev) => {
                            const next = !prev;
                            if (next) setBrushType(null);
                            return next;
                          });
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          pasteModeActive
                            ? 'bg-sky-700 text-white border-sky-700 hover:bg-sky-800'
                            : 'bg-sky-50 text-sky-800 border-sky-300 hover:bg-sky-100'
                        }`}
                      >
                        <ClipboardPaste className="w-3 h-3" />
                        {pasteModeActive ? 'Pausar pegado 1-clic' : 'Activar pegado 1-clic'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCopiedPin(null);
                          setPasteModeActive(false);
                        }}
                        title="Vaciar portapapeles"
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/60 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* ECU Connectors Tabs & Add ECU Connector Button */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1 flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5" />
                      Conectores de ECU:
                    </span>
                    <button
                      type="button"
                      onClick={() => setVisibleEcuTab('ALL')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        visibleEcuTab === 'ALL'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Todos ({vehicleDetail.ecu_connectors.length})
                    </button>
                    {vehicleDetail.ecu_connectors.map((c) => {
                      const isDraggable = canEditThisVehicle && vehicleDetail.ecu_connectors.length > 1;
                      const isDragOver = dragOverEcuId === c.id && draggedEcuId !== c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          draggable={isDraggable}
                          onDragStart={() => {
                            if (!isDraggable) return;
                            setDraggedEcuId(c.id);
                          }}
                          onDragOver={(e) => {
                            if (!isDraggable || draggedEcuId === null) return;
                            e.preventDefault();
                            setDragOverEcuId(c.id);
                          }}
                          onDragLeave={() => {
                            if (dragOverEcuId === c.id) setDragOverEcuId(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (!isDraggable || draggedEcuId === null || draggedEcuId === c.id) {
                              setDraggedEcuId(null);
                              setDragOverEcuId(null);
                              return;
                            }
                            const ids = vehicleDetail.ecu_connectors.map((item) => item.id);
                            const fromIdx = ids.indexOf(draggedEcuId);
                            const toIdx = ids.indexOf(c.id);
                            if (fromIdx !== -1 && toIdx !== -1) {
                              ids.splice(fromIdx, 1);
                              ids.splice(toIdx, 0, draggedEcuId);
                              handleReorderEcuConnectors(ids);
                            }
                            setDraggedEcuId(null);
                            setDragOverEcuId(null);
                          }}
                          onDragEnd={() => {
                            setDraggedEcuId(null);
                            setDragOverEcuId(null);
                          }}
                          title={
                            isDraggable
                              ? `${c.name} (arrastra esta pestaña para cambiar el orden)`
                              : c.name
                          }
                          onClick={() => setVisibleEcuTab(c.id)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-all ${
                            visibleEcuTab === c.id
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          } ${isDragOver ? 'ring-2 ring-sky-500 ring-offset-1' : ''} ${
                            draggedEcuId === c.id ? 'opacity-50' : ''
                          }`}
                        >
                          {isDraggable && (
                            <GripVertical
                              className={`w-3 h-3 -ml-1 cursor-grab ${
                                visibleEcuTab === c.id ? 'text-white/60' : 'text-slate-300'
                              }`}
                            />
                          )}
                          <span>
                            {c.name} ({c.rows * c.cols}p)
                          </span>
                          {c.validated && (
                            <CheckCircle2
                              className={`w-3.5 h-3.5 shrink-0 ${
                                visibleEcuTab === c.id ? 'text-emerald-400' : 'text-emerald-600'
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {canEditThisVehicle && (
                    <div className="flex items-center gap-1.5">
                      {vehicleDetail.ecu_connectors.length > 1 && (
                        <button
                          type="button"
                          onClick={handleSortEcuConnectorsByCode}
                          title="Ordenar conectores de la ECU automáticamente por código (ej. C1, C2, C3, C4)"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                        >
                          <ArrowDownAZ className="w-3.5 h-3.5" />
                          Ordenar por código
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEcuConnector(null);
                          setEcuModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Agregar Conector ECU
                      </button>
                    </div>
                  )}
                </div>

                {/* ECU Grids */}
                {visibleEcuConnectors.length === 0 ? (
                  <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center">
                    <Cpu className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-700">
                      Esta ECU todavía no tiene conectores configurados
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Agrega un conector indicando sus filas y columnas (ej. 2 filas × 40 columnas = 80 pines).
                    </p>
                    {canEditThisVehicle && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEcuConnector(null);
                          setEcuModalOpen(true);
                        }}
                        className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        Crear primer conector de ECU
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-5">
                    {visibleEcuConnectors.map((conn) => {
                      const fullIdx = vehicleDetail.ecu_connectors.findIndex(
                        (item) => item.id === conn.id
                      );
                      const showOrderArrows =
                        visibleEcuTab === 'ALL' && vehicleDetail.ecu_connectors.length > 1;
                      return (
                        <EcuGrid
                          key={conn.id}
                          connector={conn}
                          mirrored={mirrored}
                          density={density}
                          pinTypeMap={pinTypeMap}
                          wireColorMap={wireColorMap}
                          activeHighlight={activeHighlight}
                          allComponents={vehicleDetail.component_connectors}
                          activeTypeFilter={activeTypeFilter}
                          selectedPinId={selectedPinId}
                          brushType={canEditThisVehicle ? brushType : null}
                          pasteModeActive={canEditThisVehicle && pasteModeActive}
                          canEdit={canEditThisVehicle}
                          canMoveUp={fullIdx > 0}
                          canMoveDown={
                            fullIdx !== -1 && fullIdx < vehicleDetail.ecu_connectors.length - 1
                          }
                          onMoveUp={
                            showOrderArrows ? () => handleMoveEcuConnector(conn.id, -1) : undefined
                          }
                          onMoveDown={
                            showOrderArrows ? () => handleMoveEcuConnector(conn.id, 1) : undefined
                          }
                          onToggleValidated={handleToggleEcuConnectorValidated}
                          onPinClick={handlePinClick}
                          onEditConnector={(c) => {
                            setEditingEcuConnector(c);
                            setEcuModalOpen(true);
                          }}
                          onDeleteConnector={async (c) => {
                            if (
                              !window.confirm(
                                `¿Eliminar el conector "${c.name}" y todos sus pines?`
                              )
                            )
                              return;
                            await api.deleteEcuConnector(c.id);
                            showToast(`Conector ${c.name} eliminado`);
                            loadVehicleDetail(vehicleDetail.id);
                            loadVehicles(vehicleDetail.id);
                          }}
                        />
                      );
                    })}
                  </div>
                )}

                {vehicleDetail.notes && (
                  <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">Notas del vehículo: </span>
                    {vehicleDetail.notes}
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      )}

      {/* Slide-over ECU Pin Editor Drawer */}
      <PinEditorDrawer
        pin={selectedPinInfo?.pin ?? null}
        connector={selectedPinInfo?.connector ?? null}
        pinTypes={pinTypes}
        wireColors={wireColors}
        wireColorMap={wireColorMap}
        existingCategories={existingCategoriesMap}
        linkedComponents={linkedComponentsForSelectedPin}
        copiedPin={copiedPin}
        readOnly={!canEditThisVehicle}
        canManageColors={canManageColors}
        onCopyPin={handleCopyPin}
        onClose={() => setSelectedPinId(null)}
        onManageColors={(tab = 'pin_types') => {
          setColorsModalTab(tab);
          setColorsModalOpen(true);
        }}
        onSave={handleSavePin}
        onClear={handleClearPin}
      />

      {/* Custom Pin & Wire Colors Manager Modal */}
      <PinColorsModal
        open={colorsModalOpen}
        initialTab={colorsModalTab}
        definitions={pinTypeDefs}
        wireColors={wireColors}
        wireTranslations={wireTranslations}
        onClose={() => setColorsModalOpen(false)}
        onCreatePinType={async (payload) => {
          await api.createPinType(payload);
          await loadPinTypes();
          showToast(`Color "${payload.label}" agregado`);
        }}
        onUpdatePinType={async (id, payload) => {
          await api.updatePinType(id, payload);
          await loadPinTypes();
          showToast(`Color "${payload.label}" actualizado`);
        }}
        onDeletePinType={async (id) => {
          await api.deletePinType(id);
          await loadPinTypes();
          if (vehicleDetail) await loadVehicleDetail(vehicleDetail.id);
          showToast('Color eliminado');
        }}
        onCreateWireColor={async (payload) => {
          await api.createWireColor(payload);
          await loadWireColors();
          showToast(`Cable "${payload.code}" agregado`);
        }}
        onUpdateWireColor={async (id, payload) => {
          await api.updateWireColor(id, payload);
          await loadWireColors();
          showToast(`Cable "${payload.code}" actualizado`);
        }}
        onDeleteWireColor={async (id) => {
          await api.deleteWireColor(id);
          await loadWireColors();
          showToast('Color de cable eliminado');
        }}
        onCreateTranslation={async (payload) => {
          await api.createWireColorTranslation(payload);
          await loadWireColors();
          showToast(`Traducción "${payload.source_term} → ${payload.target_code}" guardada`);
        }}
        onUpdateTranslation={async (id, payload) => {
          await api.updateWireColorTranslation(id, payload);
          await loadWireColors();
          showToast('Traducción actualizada');
        }}
        onDeleteTranslation={async (id) => {
          await api.deleteWireColorTranslation(id);
          await loadWireColors();
          showToast('Traducción eliminada');
        }}
      />

      {/* Vehicle Create/Edit Modal */}
      <VehicleModal
        open={vehicleModalOpen}
        initial={editingVehicle}
        onClose={() => setVehicleModalOpen(false)}
        onSubmit={async (data) => {
          if (editingVehicle) {
            await api.updateVehicle(editingVehicle.id, data);
            showToast('Vehículo actualizado');
            await loadVehicles(editingVehicle.id);
            await loadVehicleDetail(editingVehicle.id);
          } else {
            const created = await api.createVehicle(data);
            showToast('Vehículo creado');
            await refreshSession();
            await loadVehicles(created.id);
          }
        }}
      />

      {/* Right-to-Left Collapsible Connectors Drawer */}
      {activeView === 'workspace' && vehicleDetail && (
        <ConnectorsDrawer
          open={connectorsDrawerOpen}
          onOpen={() => setConnectorsDrawerOpen(true)}
          onClose={() => setConnectorsDrawerOpen(false)}
          activeTab={explorerTab}
          onChangeTab={(tab) => setExplorerTab(tab)}
          searchQuery={searchQuery}
          onChangeSearch={(q) => {
            setSearchQuery(q);
            if (q.trim()) {
              setActiveTypeFilter(null);
              setVisibleEcuTab('ALL');
            }
          }}
          componentConnectors={vehicleDetail.component_connectors}
          activeComponentId={activeComponentId}
          activeComponent={activeComponent}
          onSelectComponent={(id) => {
            setActiveComponentId(id);
            setSelectedCategory(null);
            setSelectedSubcategory(null);
            setSelectedCircuit(null);
            setSearchQuery('');
            setActiveTypeFilter(null);
            if (id !== null) setVisibleEcuTab('ALL');
          }}
          onAddComponent={() => {
            setEditingComponent(null);
            setCompModalOpen(true);
          }}
          onEditComponent={(c) => {
            setEditingComponent(c);
            setCompModalOpen(true);
          }}
          onDeleteComponent={async (c) => {
            if (!window.confirm(`¿Eliminar el conector ${c.code} (${c.name})?`)) return;
            await api.deleteComponentConnector(c.id);
            setActiveComponentId(null);
            showToast(`Conector ${c.code} eliminado`);
            loadVehicleDetail(vehicleDetail.id);
            loadVehicles(vehicleDetail.id);
          }}
          onToggleComponentValidated={handleToggleComponentValidated}
          onReorderComponents={(ids) => handleReorderComponentConnectors(ids)}
          onSortComponentsByCode={handleSortComponentConnectorsByCode}
          pinTypes={pinTypes}
          activeTypeFilter={activeTypeFilter}
          onToggleTypeFilter={(t) => {
            setActiveTypeFilter(t);
            if (t) clearAllHighlights();
          }}
          brushType={brushType}
          onSetBrushType={(t) => {
            setBrushType(t);
            if (t) setPasteModeActive(false);
          }}
          onManageColors={() => {
            setColorsModalTab('pin_types');
            setColorsModalOpen(true);
          }}
          canManageColors={canManageColors}
          ecuConnectors={vehicleDetail.ecu_connectors}
          selectedCategory={selectedCategory}
          selectedSubcategory={selectedSubcategory}
          onSelectCategory={(cat, sub = null) => {
            setSelectedCategory(cat);
            setSelectedSubcategory(sub ?? null);
            setActiveComponentId(null);
            setSelectedCircuit(null);
            setSearchQuery('');
            setActiveTypeFilter(null);
            if (cat) setVisibleEcuTab('ALL');
          }}
          selectedCircuit={selectedCircuit}
          onSelectCircuit={(ckt) => {
            setSelectedCircuit(ckt);
            setActiveComponentId(null);
            setSelectedCategory(null);
            setSelectedSubcategory(null);
            setSearchQuery('');
            setActiveTypeFilter(null);
            if (ckt) setVisibleEcuTab('ALL');
          }}
          activeHighlight={activeHighlight}
          onClearAll={clearAllHighlights}
          pinTypeMap={pinTypeMap}
          wireColorMap={wireColorMap}
          onSelectEcuPin={(pin) => setSelectedPinId(pin.id)}
          canEdit={canEditThisVehicle}
        />
      )}

      {/* Basic / Color Pinout Report Modal (Controls Print Tier: B/W vs Color + Connectors) */}
      {vehicleDetail && (
        <BasicReportModal
          open={basicReportOpen}
          vehicle={vehicleDetail}
          pinTypeMap={pinTypeMap}
          wireColorMap={wireColorMap}
          canPrint={canPrint}
          printColors={canPrintColors}
          printConnectors={canPrintConnectors}
          planName={currentUser.role === 'admin' ? 'Administrador' : currentUser.plan?.name}
          onUpgradeClick={() => setActiveView('user_panel')}
          onClose={() => setBasicReportOpen(false)}
        />
      )}

      {/* Classic Color Wiring Schematic Modal (Plan Ilimitado / Admin) */}
      {vehicleDetail && canViewWiringDiagram && (
        <WiringDiagramModal
          open={wiringModalOpen}
          vehicle={vehicleDetail}
          initialComponentId={activeComponentId}
          pinTypeMap={pinTypeMap}
          wireColorMap={wireColorMap}
          canExport={canExport}
          onExportBlocked={() => {
            setWiringModalOpen(false);
            showToast('Tu nivel o suscripción actual no tiene habilitadas las descargas.');
            setActiveView('user_panel');
          }}
          onClose={() => setWiringModalOpen(false)}
          onToast={showToast}
        />
      )}

      {/* Excel Template & Bulk Import Modal */}
      {vehicleDetail && (
        <ExcelImportModal
          open={excelModalOpen}
          vehicle={vehicleDetail}
          pinTypes={pinTypes}
          pinTypeMap={pinTypeMap}
          wireColors={wireColors}
          wireColorMap={wireColorMap}
          wireTranslations={wireTranslations}
          canManageColors={canManageColors}
          onQuickAddTranslation={async (sourceTerm, targetCode) => {
            await api.createWireColorTranslation({
              source_term: sourceTerm,
              target_code: targetCode,
              notes: 'Agregado desde Excel',
            });
            await loadWireColors();
            showToast(`Traducción guardada: ${sourceTerm} → ${targetCode}`);
          }}
          onOpenTranslatorModal={() => {
            setColorsModalTab('translations');
            setColorsModalOpen(true);
          }}
          onClose={() => setExcelModalOpen(false)}
          onConfirmImport={async ({ items, overwriteEmpty }) => {
            const res = await api.bulkImportPins({
              vehicle_id: vehicleDetail.id,
              overwrite_empty: overwriteEmpty,
              items: items.map((it) => ({
                ecu_connector_id: it.ecu_connector_id,
                pin_label: it.pin_label,
                pin_type: it.pin_type,
                wire_color: it.wire_color,
                function_label: it.function_label,
                notes: it.notes,
                voltage_note: it.voltage_note,
                circuit_code: it.circuit_code,
                category: it.category,
                subcategory: it.subcategory,
                validated: it.validated,
                is_free_pin: it.is_free_pin,
              })),
            });
            showToast(
              `Importación lista: ${res.updated_count} pin(es) actualizados en PostgreSQL`
            );
            await loadVehicleDetail(vehicleDetail.id);
            await loadVehicles(vehicleDetail.id);
          }}
        />
      )}

      {/* ECU Connector Create/Edit Modal */}
      {vehicleDetail && (
        <EcuConnectorModal
          open={ecuModalOpen}
          initial={editingEcuConnector}
          existingCodes={vehicleDetail.ecu_connectors.map((c) => c.code)}
          onClose={() => setEcuModalOpen(false)}
          onSubmit={async (data) => {
            if (editingEcuConnector) {
              await api.updateEcuConnector(editingEcuConnector.id, data);
              showToast('Conector de ECU actualizado');
            } else {
              await api.createEcuConnector({
                vehicle_id: vehicleDetail.id,
                ...data,
              });
              showToast('Conector de ECU creado');
            }
            await loadVehicleDetail(vehicleDetail.id);
            await loadVehicles(vehicleDetail.id);
          }}
        />
      )}

      {/* Component Connector Create/Edit Modal */}
      {vehicleDetail && (
        <ComponentConnectorModal
          open={compModalOpen}
          initial={editingComponent}
          ecuConnectors={vehicleDetail.ecu_connectors}
          pinTypes={pinTypes}
          wireColors={wireColors}
          onClose={() => setCompModalOpen(false)}
          onSubmit={async (data) => {
            if (editingComponent) {
              const updated = await api.updateComponentConnector(editingComponent.id, data);
              showToast(`Conector ${updated.code} actualizado`);
              setActiveComponentId(updated.id);
              setExplorerTab('connectors');
            } else {
              const created = await api.createComponentConnector({
                vehicle_id: vehicleDetail.id,
                ...data,
              });
              showToast(`Conector ${created.code} creado`);
              setActiveComponentId(created.id);
              setExplorerTab('connectors');
            }
            await loadVehicleDetail(vehicleDetail.id);
            await loadVehicles(vehicleDetail.id);
          }}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
export default App;
