import React, { useMemo, useState } from 'react';
import {
  Edit2,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppState,
  DosageForm,
  MedicineBatch,
  PackagingStatus,
  StorageRequirement,
  StorageStatus,
} from '../types';
import {
  calculateStockPrediction,
  evaluateBatchSafety,
  formatShortDate,
  getDaysUntilExpiry,
  getExpiryClassification,
  getReservedQuantitiesByBatch,
} from '../utils/calculations';
import { ConfirmDialog, InfoTooltip, StatusLabel } from './SharedUI';

interface InventoryViewProps {
  state: AppState;
  onAddBatch: (batch: Omit<MedicineBatch, 'id' | 'lastVerifiedAt'>) => void;
  onUpdateBatch: (batch: MedicineBatch) => void;
  onDeleteBatch: (batchId: string) => void;
  onInspectSafety: (batchId: string) => void;
}

const DOSAGE_FORMS: DosageForm[] = [
  'Vial',
  'Tablet',
  'Capsule',
  'Prefilled Syringe',
  'IV Bag',
  'Oral Suspension',
  'Ampoule',
];

const STORAGE_REQUIREMENTS: StorageRequirement[] = [
  'Room Temp (15–25°C)',
  'Refrigerated (2–8°C)',
  'Controlled Cool (8–15°C)',
];

const STORAGE_STATUSES: StorageStatus[] = [
  'Verified',
  'Unverified',
  'Temperature Excursion',
];

const PACKAGING_STATUSES: PackagingStatus[] = [
  'Intact & Sealed',
  'Opened',
  'Damaged',
];

interface BatchFormState {
  batchNumber: string;
  genericName: string;
  category: string;
  strength: string;
  dosageForm: DosageForm;
  facilityId: string;
  quantity: string;
  unit: string;
  avgDailyConsumption: string;
  unitCostUsd: string;
  expiryDate: string;
  storageRequirement: StorageRequirement;
  storageStatus: StorageStatus;
  packagingStatus: PackagingStatus;
}

export function InventoryView({
  state,
  onAddBatch,
  onUpdateBatch,
  onDeleteBatch,
  onInspectSafety,
}: InventoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [hospitalFilter, setHospitalFilter] = useState<string>(
    state.role === 'hospital' ? state.activeFacilityId : 'all'
  );
  const [medicineFilter, setMedicineFilter] = useState<string>('all');
  const [expiryFilter, setExpiryFilter] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<MedicineBatch | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MedicineBatch | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const defaultExpiry = () => {
    const d = new Date();
    d.setDate(d.getDate() + 180);
    return d.toISOString().split('T')[0];
  };

  const [form, setForm] = useState<BatchFormState>({
    batchNumber: '',
    genericName: '',
    category: 'Antibiotic',
    strength: '',
    dosageForm: 'Vial',
    facilityId: state.activeFacilityId,
    quantity: '',
    unit: 'vials',
    avgDailyConsumption: '',
    unitCostUsd: '',
    expiryDate: defaultExpiry(),
    storageRequirement: 'Room Temp (15–25°C)',
    storageStatus: 'Verified',
    packagingStatus: 'Intact & Sealed',
  });

  const facilityMap = useMemo(
    () => new Map(state.facilities.map((f) => [f.id, f])),
    [state.facilities]
  );

  const uniqueMedicines = useMemo(() => {
    const set = new Set(state.batches.map((b) => b.genericName));
    return Array.from(set).sort();
  }, [state.batches]);

  const reservedByBatch = useMemo(
    () => getReservedQuantitiesByBatch(state.transfers),
    [state.transfers]
  );

  const filteredBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.batches.filter((batch) => {
      if (hospitalFilter !== 'all' && batch.facilityId !== hospitalFilter) return false;
      if (medicineFilter !== 'all' && batch.genericName !== medicineFilter) return false;

      const daysExp = getDaysUntilExpiry(batch.expiryDate);
      const expClass = getExpiryClassification(daysExp);
      if (expiryFilter !== 'all' && expClass.toLowerCase() !== expiryFilter) return false;

      if (q) {
        const facName = facilityMap.get(batch.facilityId)?.name.toLowerCase() || '';
        const matches =
          batch.genericName.toLowerCase().includes(q) ||
          batch.batchNumber.toLowerCase().includes(q) ||
          batch.strength.toLowerCase().includes(q) ||
          batch.category.toLowerCase().includes(q) ||
          facName.includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [state.batches, hospitalFilter, medicineFilter, expiryFilter, searchQuery, facilityMap]);

  const openAddModal = () => {
    setEditingBatch(null);
    setFormErrors({});
    setForm({
      batchNumber: `MED-2026-${Math.floor(100 + Math.random() * 899)}`,
      genericName: '',
      category: 'Antibiotic',
      strength: '',
      dosageForm: 'Vial',
      facilityId:
        hospitalFilter !== 'all' ? hospitalFilter : state.activeFacilityId,
      quantity: '',
      unit: 'vials',
      avgDailyConsumption: '',
      unitCostUsd: '8.00',
      expiryDate: defaultExpiry(),
      storageRequirement: 'Room Temp (15–25°C)',
      storageStatus: 'Verified',
      packagingStatus: 'Intact & Sealed',
    });
    setModalOpen(true);
  };

  const openEditModal = (batch: MedicineBatch) => {
    setEditingBatch(batch);
    setFormErrors({});
    setForm({
      batchNumber: batch.batchNumber,
      genericName: batch.genericName,
      category: batch.category,
      strength: batch.strength,
      dosageForm: batch.dosageForm,
      facilityId: batch.facilityId,
      quantity: String(batch.quantity),
      unit: batch.unit,
      avgDailyConsumption: String(batch.avgDailyConsumption),
      unitCostUsd: String(batch.unitCostUsd),
      expiryDate: batch.expiryDate,
      storageRequirement: batch.storageRequirement,
      storageStatus: batch.storageStatus,
      packagingStatus: batch.packagingStatus,
    });
    setModalOpen(true);
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (form.batchNumber.trim().length < 4) {
      errors.batchNumber = 'Enter a batch number (at least 4 characters).';
    }
    if (form.genericName.trim().length < 2) {
      errors.genericName = 'Generic medicine name is required.';
    }
    if (form.strength.trim().length < 1) {
      errors.strength = 'Strength (e.g. 500 mg, 1 g) is required.';
    }
    const qty = Number(form.quantity);
    if (!form.quantity || Number.isNaN(qty) || qty < 0) {
      errors.quantity = 'Enter a valid quantity (0 or greater).';
    }
    if (form.unit.trim().length < 1) {
      errors.unit = 'Unit (e.g. vials, tablets) is required.';
    }
    const daily = Number(form.avgDailyConsumption);
    if (form.avgDailyConsumption === '' || Number.isNaN(daily) || daily < 0) {
      errors.avgDailyConsumption = 'Enter a valid daily usage (0 or greater).';
    }
    const cost = Number(form.unitCostUsd);
    if (form.unitCostUsd === '' || Number.isNaN(cost) || cost < 0) {
      errors.unitCostUsd = 'Enter a valid unit cost (0 or greater).';
    }
    if (!form.expiryDate) {
      errors.expiryDate = 'Expiry date is required.';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    const payload = {
      batchNumber: form.batchNumber.trim(),
      genericName: form.genericName.trim(),
      category: form.category.trim() || 'General',
      strength: form.strength.trim(),
      dosageForm: form.dosageForm,
      facilityId: form.facilityId,
      quantity: Number(form.quantity),
      unit: form.unit.trim(),
      avgDailyConsumption: Number(form.avgDailyConsumption),
      unitCostUsd: Number(form.unitCostUsd),
      expiryDate: form.expiryDate,
      storageRequirement: form.storageRequirement,
      storageStatus: form.storageStatus,
      packagingStatus: form.packagingStatus,
    };

    if (editingBatch) {
      onUpdateBatch({
        ...editingBatch,
        ...payload,
        lastVerifiedAt: new Date().toISOString(),
      });
    } else {
      onAddBatch(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Medicine Inventory
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Add, edit, filter, and monitor medicine batches with live surplus, shortage, and safety indicators.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Medicine Batch</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search batch #, medicine, strength..."
            aria-label="Search medicine inventory"
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
          />
        </div>

        <div>
          <select
            value={hospitalFilter}
            onChange={(e) => setHospitalFilter(e.target.value)}
            aria-label="Filter by hospital"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">All Facilities ({state.facilities.length})</option>
            {state.facilities.map((fac) => (
              <option key={fac.id} value={fac.id}>
                {fac.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={medicineFilter}
            onChange={(e) => setMedicineFilter(e.target.value)}
            aria-label="Filter by medicine name"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">All Generic Medicines</option>
            {uniqueMedicines.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={expiryFilter}
            onChange={(e) => setExpiryFilter(e.target.value)}
            aria-label="Filter by expiry status"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">All Expiry Statuses</option>
            <option value="healthy">Healthy (&gt; 90 days)</option>
            <option value="approaching">Approaching (31–90 days)</option>
            <option value="critical">Critical (≤ 30 days)</option>
            <option value="expired">Expired</option>
          </select>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredBatches.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-base font-semibold text-slate-900">
              No medicine batches match your filters
            </p>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Clear your search or filter selections, or add a new medicine batch to this facility.
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setHospitalFilter('all');
                  setMedicineFilter('all');
                  setExpiryFilter('all');
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Clear Filters
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                Add Medicine Batch
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Batch & Medicine</th>
                  <th className="py-3 px-4">Facility</th>
                  <th className="py-3 px-4 text-right">Stock</th>
                  <th className="py-3 px-4">Stock Status</th>
                  <th className="py-3 px-4">Expiry</th>
                  <th className="py-3 px-4">Storage & Safety</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredBatches.map((batch) => {
                  const fac = facilityMap.get(batch.facilityId);
                  const pred = calculateStockPrediction(batch);
                  const safety = evaluateBatchSafety(batch, state.alerts);
                  const daysExp = getDaysUntilExpiry(batch.expiryDate);
                  const expClass = getExpiryClassification(daysExp);

                  return (
                    <tr key={batch.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-semibold text-slate-900">
                          {batch.genericName}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {batch.strength} · {batch.dosageForm}
                        </div>
                        <div className="text-xs font-mono-tabular text-slate-500 mt-0.5">
                          {batch.batchNumber}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="text-sm font-medium text-slate-800">
                          {fac?.name || 'Unknown'}
                        </div>
                        <div className="text-xs text-slate-500">{fac?.sector}</div>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right font-mono-tabular">
                        <div className="font-semibold text-slate-900">
                          {batch.quantity.toLocaleString()} {batch.unit}
                        </div>
                        <div className="text-xs text-slate-500">
                          {batch.avgDailyConsumption}/day ·{' '}
                          {pred.daysOfStock === Infinity
                            ? '∞'
                            : `${pred.daysOfStock}d left`}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        {pred.isSurplus ? (
                          <div className="space-y-0.5">
                            <StatusLabel tone="teal" text="Surplus" />
                            <div className="text-xs text-slate-500 font-mono-tabular">
                              {Math.max(
                                0,
                                pred.transferableSurplusQty -
                                  (reservedByBatch.get(batch.id) ?? 0)
                              ).toLocaleString()}{' '}
                              {batch.unit} excess
                              {(reservedByBatch.get(batch.id) ?? 0) > 0 &&
                                ` (${(reservedByBatch.get(batch.id) ?? 0).toLocaleString()} reserved)`}
                            </div>
                          </div>
                        ) : pred.classification === 'Critical' ? (
                          <StatusLabel tone="danger" text="Critical Low" />
                        ) : pred.classification === 'Warning' ? (
                          <StatusLabel tone="warning" text="Low Stock" />
                        ) : (
                          <StatusLabel tone="success" text="Healthy" />
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono-tabular text-xs font-medium text-slate-800">
                          {formatShortDate(batch.expiryDate)}
                        </div>
                        <div className="mt-0.5">
                          {expClass === 'Expired' ? (
                            <StatusLabel tone="danger" text={`Expired (${Math.abs(daysExp)}d ago)`} />
                          ) : expClass === 'Critical' ? (
                            <StatusLabel tone="danger" text={`${daysExp}d left`} />
                          ) : expClass === 'Approaching' ? (
                            <StatusLabel tone="warning" text={`${daysExp}d left`} />
                          ) : (
                            <span className="text-xs text-slate-500 font-mono-tabular">
                              {daysExp}d remaining
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="text-xs text-slate-700">{batch.storageRequirement}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Storage: {batch.storageStatus}
                        </div>
                        <div className="mt-1">
                          <StatusLabel
                            tone={
                              safety.status === 'PASS'
                                ? 'success'
                                : safety.status === 'REVIEW'
                                ? 'warning'
                                : 'danger'
                            }
                            text={`Safety: ${safety.status}`}
                          />
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onInspectSafety(batch.id)}
                            title="Inspect batch safety checks"
                            aria-label={`Inspect safety for ${batch.batchNumber}`}
                            className="p-2 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg transition-colors"
                          >
                            <ShieldCheck className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(batch)}
                            title="Edit medicine batch"
                            aria-label={`Edit ${batch.batchNumber}`}
                            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(batch)}
                            title="Delete medicine batch"
                            aria-label={`Delete ${batch.batchNumber}`}
                            className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-modal-title"
        >
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="batch-modal-title" className="text-lg font-bold text-slate-900">
                {editingBatch ? `Edit Batch ${editingBatch.batchNumber}` : 'Add Medicine Batch'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Batch Number *
                  </label>
                  <input
                    type="text"
                    value={form.batchNumber}
                    onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
                    placeholder="e.g. CEF-2026-884A"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 font-mono-tabular"
                  />
                  {formErrors.batchNumber && (
                    <p className="text-xs text-red-600 mt-1">{formErrors.batchNumber}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Facility *
                  </label>
                  <select
                    value={form.facilityId}
                    onChange={(e) => setForm({ ...form, facilityId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {state.facilities.map((fac) => (
                      <option key={fac.id} value={fac.id}>
                        {fac.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Generic Medicine Name *
                  </label>
                  <input
                    type="text"
                    value={form.genericName}
                    onChange={(e) => setForm({ ...form, genericName: e.target.value })}
                    placeholder="e.g. Ceftriaxone Sodium"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  {formErrors.genericName && (
                    <p className="text-xs text-red-600 mt-1">{formErrors.genericName}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Therapeutic Category
                  </label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="e.g. Antibiotic"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Strength *
                  </label>
                  <input
                    type="text"
                    value={form.strength}
                    onChange={(e) => setForm({ ...form, strength: e.target.value })}
                    placeholder="e.g. 1 g or 500 mg"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  {formErrors.strength && (
                    <p className="text-xs text-red-600 mt-1">{formErrors.strength}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Dosage Form *
                  </label>
                  <select
                    value={form.dosageForm}
                    onChange={(e) =>
                      setForm({ ...form, dosageForm: e.target.value as DosageForm })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {DOSAGE_FORMS.map((df) => (
                      <option key={df} value={df}>
                        {df}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Available Quantity *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    placeholder="e.g. 240"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 font-mono-tabular"
                  />
                  {formErrors.quantity && (
                    <p className="text-xs text-red-600 mt-1">{formErrors.quantity}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Unit *
                  </label>
                  <input
                    type="text"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="e.g. vials, capsules, bags"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  {formErrors.unit && (
                    <p className="text-xs text-red-600 mt-1">{formErrors.unit}</p>
                  )}
                </div>

                <div>
                  <label className="flex items-center gap-1 text-xs font-semibold text-slate-700 mb-1">
                    <span>Average Daily Consumption *</span>
                    <InfoTooltip text="Used to calculate estimated days of stock remaining: Quantity ÷ Daily Consumption." />
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={form.avgDailyConsumption}
                    onChange={(e) =>
                      setForm({ ...form, avgDailyConsumption: e.target.value })
                    }
                    placeholder="e.g. 10"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 font-mono-tabular"
                  />
                  {formErrors.avgDailyConsumption && (
                    <p className="text-xs text-red-600 mt-1">
                      {formErrors.avgDailyConsumption}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Unit Value (USD) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.05"
                    value={form.unitCostUsd}
                    onChange={(e) => setForm({ ...form, unitCostUsd: e.target.value })}
                    placeholder="e.g. 8.50"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 font-mono-tabular"
                  />
                  {formErrors.unitCostUsd && (
                    <p className="text-xs text-red-600 mt-1">{formErrors.unitCostUsd}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expiry Date *
                  </label>
                  <input
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 font-mono-tabular"
                  />
                  {formErrors.expiryDate && (
                    <p className="text-xs text-red-600 mt-1">{formErrors.expiryDate}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Storage Requirement
                  </label>
                  <select
                    value={form.storageRequirement}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        storageRequirement: e.target.value as StorageRequirement,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {STORAGE_REQUIREMENTS.map((sr) => (
                      <option key={sr} value={sr}>
                        {sr}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Recorded Storage Status
                  </label>
                  <select
                    value={form.storageStatus}
                    onChange={(e) =>
                      setForm({ ...form, storageStatus: e.target.value as StorageStatus })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {STORAGE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Packaging Condition
                  </label>
                  <select
                    value={form.packagingStatus}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        packagingStatus: e.target.value as PackagingStatus,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {PACKAGING_STATUSES.map((pk) => (
                      <option key={pk} value={pk}>
                        {pk}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                >
                  {editingBatch ? 'Save Changes' : 'Add Batch to Inventory'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Medicine Batch?"
        description={
          deleteTarget
            ? `Are you sure you want to remove batch ${deleteTarget.batchNumber} (${deleteTarget.genericName} ${deleteTarget.strength}) from demo inventory? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Batch"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteBatch(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
