import {
  ActivityEntry,
  AppState,
  ExpiryClassification,
  Facility,
  MedicineBatch,
  QualityAlert,
  SafetyStatus,
  StockClassification,
  TransferRequest,
  TransferStatus,
} from '../types';

export function getDaysUntilExpiry(expiryDateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expiryDateStr + 'T00:00:00');
  const diffMs = expiry.getTime() - today.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function getExpiryClassification(daysUntilExpiry: number): ExpiryClassification {
  if (Number.isNaN(daysUntilExpiry) || daysUntilExpiry <= 0) return 'Expired';
  if (daysUntilExpiry <= 30) return 'Critical';
  if (daysUntilExpiry <= 90) return 'Approaching';
  return 'Healthy';
}

export interface StockPrediction {
  daysOfStock: number;
  classification: StockClassification;
  isSurplus: boolean;
  transferableSurplusQty: number;
  requiredTo14DayBuffer: number;
  estimatedStockOutDate: string | null;
  formulaText: string;
  explanationText: string;
}

export function calculateStockPrediction(batch: MedicineBatch): StockPrediction {
  const qty = Math.max(0, batch.quantity);
  const daily = Math.max(0, batch.avgDailyConsumption);

  if (daily === 0) {
    return {
      daysOfStock: Infinity,
      classification: 'Healthy',
      isSurplus: qty > 0,
      transferableSurplusQty: qty,
      requiredTo14DayBuffer: 0,
      estimatedStockOutDate: null,
      formulaText: `${qty} ${batch.unit} ÷ 0 ${batch.unit}/day = No active consumption`,
      explanationText: 'Average daily consumption is recorded as 0, so stock-out date cannot be projected from usage.',
    };
  }

  const daysOfStock = qty / daily;
  const roundedDays = Math.round(daysOfStock * 10) / 10;

  let classification: StockClassification = 'Healthy';
  if (daysOfStock <= 3) {
    classification = 'Critical';
  } else if (daysOfStock <= 7) {
    classification = 'Warning';
  }

  // Retain at least 14 days of safety buffer at the source facility before classifying excess as transferable surplus
  const safetyBufferQty = Math.ceil(daily * 14);
  const transferableSurplusQty = Math.max(0, Math.floor(qty - safetyBufferQty));
  const isSurplus = daysOfStock >= 20 && transferableSurplusQty > 0;
  const requiredTo14DayBuffer = Math.max(0, safetyBufferQty - qty);

  const stockOutDateObj = new Date();
  stockOutDateObj.setHours(12, 0, 0, 0);
  stockOutDateObj.setDate(stockOutDateObj.getDate() + Math.floor(daysOfStock));
  const estimatedStockOutDate = stockOutDateObj.toISOString().split('T')[0];

  const formulaText = `${qty.toLocaleString()} ${batch.unit} ÷ ${daily} ${batch.unit}/day = ${roundedDays} days`;

  let explanationText = '';
  if (classification === 'Critical') {
    explanationText = `Critical shortage risk: at ${daily} ${batch.unit}/day, current stock lasts ${roundedDays} days (at or below 3-day threshold). Estimated depletion on ${formatShortDate(estimatedStockOutDate)}.`;
  } else if (classification === 'Warning') {
    explanationText = `Shortage warning: at ${daily} ${batch.unit}/day, stock covers ${roundedDays} days (4–7 day window). Needs ${requiredTo14DayBuffer.toLocaleString()} ${batch.unit} to restore a 14-day buffer.`;
  } else if (isSurplus) {
    explanationText = `Surplus identified: ${roundedDays} days of stock on hand exceeds the 14-day safety reserve (${safetyBufferQty} ${batch.unit}), leaving ${transferableSurplusQty.toLocaleString()} ${batch.unit} potentially transferable.`;
  } else {
    explanationText = `Healthy buffer: ${roundedDays} days of stock remaining (> 7 days).`;
  }

  return {
    daysOfStock: roundedDays,
    classification,
    isSurplus,
    transferableSurplusQty,
    requiredTo14DayBuffer,
    estimatedStockOutDate,
    formulaText,
    explanationText,
  };
}

export interface SafetyCheckItem {
  key: string;
  label: string;
  outcome: 'PASS' | 'REVIEW' | 'BLOCKED';
  detail: string;
}

export interface BatchSafetyEvaluation {
  status: SafetyStatus;
  eligibleForRedistribution: boolean;
  checks: SafetyCheckItem[];
  summaryReason: string;
  matchingAlerts: QualityAlert[];
  daysUntilExpiry: number;
}

export function evaluateBatchSafety(
  batch: MedicineBatch,
  alerts: QualityAlert[]
): BatchSafetyEvaluation {
  const daysUntilExpiry = getDaysUntilExpiry(batch.expiryDate);
  const matchingAlerts = alerts.filter(
    (a) =>
      a.active &&
      a.batchNumber.trim().toLowerCase() === batch.batchNumber.trim().toLowerCase()
  );

  const checks: SafetyCheckItem[] = [];

  // 1. Medicine Identity
  const hasIdentity = batch.genericName.trim().length >= 2 && batch.category.trim().length > 0;
  checks.push({
    key: 'identity',
    label: 'Medicine Identity',
    outcome: hasIdentity ? 'PASS' : 'BLOCKED',
    detail: hasIdentity
      ? `Verified generic identity: ${batch.genericName} (${batch.category}).`
      : 'Missing or incomplete generic medicine identity.',
  });

  // 2. Strength & Dosage Form
  const hasSpec = batch.strength.trim().length > 0 && batch.dosageForm.trim().length > 0;
  checks.push({
    key: 'spec',
    label: 'Strength & Dosage Form',
    outcome: hasSpec ? 'PASS' : 'BLOCKED',
    detail: hasSpec
      ? `Specified as ${batch.strength} · ${batch.dosageForm}.`
      : 'Strength or dosage form missing.',
  });

  // 3. Batch Number
  const hasBatch = batch.batchNumber.trim().length >= 4;
  checks.push({
    key: 'batchNumber',
    label: 'Batch Traceability Code',
    outcome: hasBatch ? 'PASS' : 'BLOCKED',
    detail: hasBatch
      ? `Lot code ${batch.batchNumber} recorded.`
      : 'Invalid or missing batch lot number.',
  });

  // 4. Expiry Date
  let expiryOutcome: 'PASS' | 'REVIEW' | 'BLOCKED' = 'PASS';
  let expiryDetail = `${daysUntilExpiry} days remaining (expires ${formatShortDate(batch.expiryDate)}).`;
  if (Number.isNaN(daysUntilExpiry)) {
    expiryOutcome = 'BLOCKED';
    expiryDetail = 'Invalid or missing expiry date. Redistribution strictly prohibited.';
  } else if (daysUntilExpiry <= 0) {
    expiryOutcome = 'BLOCKED';
    expiryDetail = `Expired ${Math.abs(daysUntilExpiry)} day(s) ago on ${formatShortDate(batch.expiryDate)}. Redistribution strictly prohibited.`;
  } else if (daysUntilExpiry < 30) {
    expiryOutcome = 'REVIEW';
    expiryDetail = `Critical short shelf life (${daysUntilExpiry} days remaining). Requires manual pharmacist review; automated inter-facility transfer blocked (< 30 days).`;
  }
  checks.push({
    key: 'expiry',
    label: 'Expiry & Shelf-Life Check',
    outcome: expiryOutcome,
    detail: expiryDetail,
  });

  // 5. Recall / Quality Alert Lookup
  const hasRecall = matchingAlerts.some((a) => a.severity === 'Recall');
  const hasAdvisory = matchingAlerts.some((a) => a.severity !== 'Recall');
  let alertOutcome: 'PASS' | 'REVIEW' | 'BLOCKED' = 'PASS';
  let alertDetail = 'No active demo recalls or quality alerts matched this batch number.';
  if (hasRecall) {
    alertOutcome = 'BLOCKED';
    alertDetail = matchingAlerts.find((a) => a.severity === 'Recall')!.title;
  } else if (hasAdvisory) {
    alertOutcome = 'REVIEW';
    alertDetail = matchingAlerts[0].title;
  }
  checks.push({
    key: 'alerts',
    label: 'Recall & Quality Alert Registry',
    outcome: alertOutcome,
    detail: alertDetail,
  });

  // 6. Storage Condition History
  let storageOutcome: 'PASS' | 'REVIEW' | 'BLOCKED' = 'PASS';
  let storageDetail = `${batch.storageRequirement} — Storage log verified.`;
  if (batch.storageStatus === 'Temperature Excursion') {
    storageOutcome = 'BLOCKED';
    storageDetail = `Temperature excursion recorded against ${batch.storageRequirement}. Blocked from transfer.`;
  } else if (batch.storageStatus === 'Unverified') {
    storageOutcome = 'BLOCKED';
    storageDetail = `Storage verification missing for ${batch.storageRequirement}. Unverified batches cannot be recommended.`;
  }
  checks.push({
    key: 'storage',
    label: 'Storage Condition History',
    outcome: storageOutcome,
    detail: storageDetail,
  });

  // 7. Packaging Integrity
  let packagingOutcome: 'PASS' | 'REVIEW' | 'BLOCKED' = 'PASS';
  let packagingDetail = 'Primary and outer packaging reported intact and factory sealed.';
  if (batch.packagingStatus === 'Damaged') {
    packagingOutcome = 'BLOCKED';
    packagingDetail = 'Damaged packaging reported. Ineligible for redistribution.';
  } else if (batch.packagingStatus === 'Opened') {
    packagingOutcome = 'BLOCKED';
    packagingDetail = 'Opened container/carton reported. Only sealed original batches are eligible.';
  }
  checks.push({
    key: 'packaging',
    label: 'Packaging Integrity',
    outcome: packagingOutcome,
    detail: packagingDetail,
  });

  // Manual quarantine override
  if (batch.manualReview?.decision === 'Quarantined') {
    checks.push({
      key: 'manual',
      label: 'Manual Authorised Review',
      outcome: 'BLOCKED',
      detail: `Manually quarantined by ${batch.manualReview.reviewerName}: ${batch.manualReview.notes}`,
    });
  } else if (batch.manualReview?.decision === 'Hold for Inspection') {
    checks.push({
      key: 'manual',
      label: 'Manual Authorised Review',
      outcome: 'REVIEW',
      detail: `Placed on manual hold by ${batch.manualReview.reviewerName}: ${batch.manualReview.notes}`,
    });
  }

  const hasBlocked = checks.some((c) => c.outcome === 'BLOCKED');
  const hasReview = checks.some((c) => c.outcome === 'REVIEW');

  // Note: Even if manualReview === 'Verified', hard safety blocks (expired, recall, damaged, unverified storage) NEVER become PASS.
  let status: SafetyStatus = 'PASS';
  if (hasBlocked) {
    status = 'BLOCKED';
  } else if (hasReview) {
    if (
      batch.manualReview?.decision === 'Verified' &&
      daysUntilExpiry >= 14 &&
      !hasRecall &&
      batch.storageStatus === 'Verified' &&
      batch.packagingStatus === 'Intact & Sealed'
    ) {
      // Authorised reviewer cleared a non-blocking advisory
      status = 'PASS';
    } else {
      status = 'REVIEW';
    }
  }

  // Redistribution eligibility requires PASS AND at least 30 days shelf life
  const eligibleForRedistribution = status === 'PASS' && daysUntilExpiry >= 30;

  let summaryReason =
    'All automated checks passed. Note: Automated verification does not constitute legal, pharmacist, or regulatory approval.';
  if (status === 'BLOCKED') {
    const blockedLabels = checks
      .filter((c) => c.outcome === 'BLOCKED')
      .map((c) => c.label)
      .join(', ');
    summaryReason = `Blocked from redistribution due to: ${blockedLabels}.`;
  } else if (status === 'REVIEW') {
    const reviewLabels = checks
      .filter((c) => c.outcome === 'REVIEW')
      .map((c) => c.label)
      .join(', ');
    summaryReason = `Requires authorised manual review (${reviewLabels}) before any action.`;
  } else if (!eligibleForRedistribution) {
    summaryReason = 'Passed local inspection, but remaining shelf life (< 30 days) restricts inter-facility redistribution.';
  }

  return {
    status,
    eligibleForRedistribution,
    checks,
    summaryReason,
    matchingAlerts,
    daysUntilExpiry,
  };
}

export const ACTIVE_RESERVATION_STATUSES: ReadonlyArray<TransferStatus> = [
  'Pending Approval',
  'Approved',
  'Dispatched',
];

export const ALLOWED_TRANSFER_TRANSITIONS: Record<
  TransferStatus,
  ReadonlyArray<TransferStatus>
> = {
  Suggested: ['Pending Approval', 'Rejected'],
  'Pending Approval': ['Approved', 'Rejected'],
  Approved: ['Dispatched'],
  Dispatched: ['Received'],
  Received: [],
  Rejected: [],
};

export function isActiveReservationStatus(status: TransferStatus): boolean {
  return ACTIVE_RESERVATION_STATUSES.includes(status);
}

export function getReservedQuantityForBatch(
  batchId: string,
  transfers: TransferRequest[],
  excludeTransferId?: string
): number {
  return transfers.reduce((sum, tr) => {
    if (excludeTransferId && tr.id === excludeTransferId) return sum;
    if (tr.sourceBatchId !== batchId) return sum;
    if (!isActiveReservationStatus(tr.status)) return sum;
    if (!Number.isFinite(tr.quantity) || tr.quantity <= 0) return sum;
    return sum + tr.quantity;
  }, 0);
}

export function getReservedQuantitiesByBatch(
  transfers: TransferRequest[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const tr of transfers) {
    if (!isActiveReservationStatus(tr.status)) continue;
    if (!Number.isFinite(tr.quantity) || tr.quantity <= 0) continue;
    map.set(tr.sourceBatchId, (map.get(tr.sourceBatchId) ?? 0) + tr.quantity);
  }
  return map;
}

export function getAvailableTransferableQuantity(
  batch: MedicineBatch,
  transfers: TransferRequest[],
  excludeTransferId?: string
): number {
  const prediction = calculateStockPrediction(batch);
  const reservedQty = getReservedQuantityForBatch(
    batch.id,
    transfers,
    excludeTransferId
  );
  return Math.max(0, prediction.transferableSurplusQty - reservedQty);
}

export function canTransitionTransferStatus(
  currentStatus: TransferStatus,
  nextStatus: TransferStatus
): boolean {
  return ALLOWED_TRANSFER_TRANSITIONS[currentStatus]?.includes(nextStatus) ?? false;
}

export function validateTransferTransition(
  currentStatus: TransferStatus,
  nextStatus: TransferStatus
): { valid: true } | { valid: false; reason: string } {
  const allowed = ALLOWED_TRANSFER_TRANSITIONS[currentStatus] ?? [];
  if (allowed.includes(nextStatus)) {
    return { valid: true };
  }
  if (allowed.length === 0) {
    return {
      valid: false,
      reason: `Invalid transition: transfer in "${currentStatus}" status is final and cannot transition to "${nextStatus}".`,
    };
  }
  return {
    valid: false,
    reason: `Invalid transition: cannot move transfer from "${currentStatus}" to "${nextStatus}". Allowed next status(es): ${allowed.join(', ')}.`,
  };
}

function appendActivityInState(
  prev: AppState,
  entry: Omit<ActivityEntry, 'id' | 'timestamp'>,
  timestamp: string
): ActivityEntry[] {
  const newAct: ActivityEntry = {
    id: `act-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
    timestamp,
    ...entry,
  };
  return [newAct, ...prev.activities].slice(0, 40);
}

export type TransferMutationResult =
  | {
      ok: true;
      nextState: AppState;
      transfer: TransferRequest;
      message: string;
    }
  | {
      ok: false;
      error: string;
    };

export function createTransferRequestInState(
  state: AppState,
  match: MatchCandidate,
  customQty: number
): TransferMutationResult {
  if (
    typeof customQty !== 'number' ||
    !Number.isFinite(customQty) ||
    customQty <= 0 ||
    !Number.isInteger(customQty)
  ) {
    return {
      ok: false,
      error: 'Invalid transfer quantity: enter a positive whole number greater than 0.',
    };
  }

  const sourceBatch = state.batches.find((b) => b.id === match.surplusBatch.id);
  if (!sourceBatch) {
    return {
      ok: false,
      error: 'Cannot submit transfer: source batch no longer exists in inventory.',
    };
  }

  const sourceFacility = state.facilities.find(
    (f) => f.id === sourceBatch.facilityId
  );
  const targetFacility = state.facilities.find(
    (f) => f.id === match.targetFacility.id
  );
  if (!sourceFacility || !targetFacility) {
    return {
      ok: false,
      error: 'Cannot submit transfer: source or target facility was not found.',
    };
  }
  if (sourceFacility.id === targetFacility.id) {
    return {
      ok: false,
      error: 'Cannot submit transfer: source and target facilities must be different.',
    };
  }

  const safety = evaluateBatchSafety(sourceBatch, state.alerts);
  if (!safety.eligibleForRedistribution) {
    return {
      ok: false,
      error: `Cannot submit transfer: batch ${sourceBatch.batchNumber} failed safety eligibility (${safety.summaryReason}).`,
    };
  }

  const prediction = calculateStockPrediction(sourceBatch);
  const reservedQty = getReservedQuantityForBatch(
    sourceBatch.id,
    state.transfers
  );
  const availableTransferable = Math.max(
    0,
    prediction.transferableSurplusQty - reservedQty
  );

  if (availableTransferable <= 0) {
    return {
      ok: false,
      error: `Cannot submit transfer: batch ${sourceBatch.batchNumber} has 0 unreserved transferable ${sourceBatch.unit} remaining (${reservedQty} ${sourceBatch.unit} reserved by active transfers).`,
    };
  }

  if (customQty > availableTransferable || customQty > sourceBatch.quantity) {
    return {
      ok: false,
      error: `Requested quantity (${customQty} ${sourceBatch.unit}) exceeds available unreserved surplus (${availableTransferable} ${sourceBatch.unit} available; ${reservedQty} ${sourceBatch.unit} already reserved).`,
    };
  }

  const now = new Date().toISOString();
  const actor =
    state.role === 'admin'
      ? 'Network Administrator (Demo)'
      : state.facilities.find((f) => f.id === state.activeFacilityId)
          ?.coordinator || 'Hospital Coordinator (Demo)';

  const existingIds = new Set(state.transfers.map((t) => t.id));
  let transferId = `TRF-2026-${Math.floor(200 + Math.random() * 799)}`;
  while (existingIds.has(transferId)) {
    transferId = `TRF-2026-${Math.floor(200 + Math.random() * 7999)}`;
  }

  const targetBatch = state.batches.find((b) => b.id === match.shortageBatch.id);

  const newTransfer: TransferRequest = {
    id: transferId,
    sourceBatchId: sourceBatch.id,
    sourceFacilityId: sourceFacility.id,
    targetFacilityId: targetFacility.id,
    targetBatchId: targetBatch?.id,
    genericName: sourceBatch.genericName,
    strength: sourceBatch.strength,
    dosageForm: sourceBatch.dosageForm,
    unit: sourceBatch.unit,
    quantity: customQty,
    estimatedValueUsd:
      Math.round(customQty * sourceBatch.unitCostUsd * 100) / 100,
    matchScore: match.matchScore,
    matchExplanation: match.matchExplanation,
    status: 'Pending Approval',
    requestedBy: actor,
    createdAt: now,
    updatedAt: now,
    history: [
      {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 10000)}-1`,
        status: 'Suggested',
        timestamp: now,
        actor: 'MediBridge Matching Engine',
        note: `Matched ${sourceBatch.batchNumber} (Score ${match.matchScore}/100).`,
      },
      {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 10000)}-2`,
        status: 'Pending Approval',
        timestamp: now,
        actor,
        note: `Submitted demo transfer request for ${customQty} ${sourceBatch.unit}.`,
      },
    ],
  };

  const nextState: AppState = {
    ...state,
    transfers: [newTransfer, ...state.transfers],
    activities: appendActivityInState(
      state,
      {
        actor,
        facilityId: targetFacility.id,
        category: 'Transfer',
        summary: `Submitted transfer request ${newTransfer.id}: ${customQty} ${newTransfer.unit} of ${newTransfer.genericName} (${sourceFacility.name} → ${targetFacility.name}).`,
      },
      now
    ),
  };

  return {
    ok: true,
    nextState,
    transfer: newTransfer,
    message: `Transfer request ${newTransfer.id} submitted for approval.`,
  };
}

export function transitionTransferInState(
  state: AppState,
  transferId: string,
  nextStatus: TransferStatus,
  actor: string,
  note: string
): TransferMutationResult {
  const tr = state.transfers.find((t) => t.id === transferId);
  if (!tr) {
    return {
      ok: false,
      error: `Transfer ${transferId} was not found.`,
    };
  }

  const transitionCheck = validateTransferTransition(tr.status, nextStatus);
  if (!transitionCheck.valid) {
    return {
      ok: false,
      error: transitionCheck.reason,
    };
  }

  const sourceBatch = state.batches.find((b) => b.id === tr.sourceBatchId);

  // Recheck safety and available stock (accounting for reservations) before Pending Approval, Approved, or Dispatched
  if (
    nextStatus === 'Pending Approval' ||
    nextStatus === 'Approved' ||
    nextStatus === 'Dispatched'
  ) {
    const actionLabel =
      nextStatus === 'Approved'
        ? 'Approval'
        : nextStatus === 'Dispatched'
        ? 'Dispatch'
        : 'Submission';

    if (!sourceBatch) {
      return {
        ok: false,
        error: `${actionLabel} blocked: source batch no longer exists in inventory.`,
      };
    }

    const safety = evaluateBatchSafety(sourceBatch, state.alerts);
    if (!safety.eligibleForRedistribution) {
      return {
        ok: false,
        error: `${actionLabel} blocked: batch ${sourceBatch.batchNumber} is not safety-eligible (${safety.summaryReason}).`,
      };
    }

    if (
      typeof tr.quantity !== 'number' ||
      !Number.isFinite(tr.quantity) ||
      tr.quantity <= 0
    ) {
      return {
        ok: false,
        error: `${actionLabel} blocked: transfer quantity is invalid.`,
      };
    }

    const availableForThisTransfer = getAvailableTransferableQuantity(
      sourceBatch,
      state.transfers,
      tr.id
    );
    const otherReserved = getReservedQuantityForBatch(
      sourceBatch.id,
      state.transfers,
      tr.id
    );

    if (
      tr.quantity > availableForThisTransfer ||
      tr.quantity > sourceBatch.quantity
    ) {
      return {
        ok: false,
        error: `${actionLabel} blocked: insufficient unreserved stock (${availableForThisTransfer} ${sourceBatch.unit} available, ${otherReserved} ${sourceBatch.unit} reserved by other active transfers, ${sourceBatch.quantity} ${sourceBatch.unit} on hand).`,
      };
    }
  }

  const now = new Date().toISOString();
  let updatedBatches = state.batches;
  let resolvedTargetBatchId = tr.targetBatchId;

  if (nextStatus === 'Received') {
    if (!sourceBatch) {
      return {
        ok: false,
        error: 'Receipt blocked: source batch no longer exists in inventory.',
      };
    }
    if (
      typeof tr.quantity !== 'number' ||
      !Number.isFinite(tr.quantity) ||
      tr.quantity <= 0
    ) {
      return {
        ok: false,
        error: 'Receipt blocked: transfer quantity is invalid.',
      };
    }
    if (sourceBatch.quantity < tr.quantity) {
      return {
        ok: false,
        error: `Receipt blocked: source batch ${sourceBatch.batchNumber} has only ${sourceBatch.quantity} ${sourceBatch.unit} remaining, which cannot fulfill ${tr.quantity} ${tr.unit}.`,
      };
    }

    let matchingTarget = tr.targetBatchId
      ? state.batches.find(
          (b) =>
            b.id === tr.targetBatchId &&
            b.id !== sourceBatch.id &&
            b.facilityId === tr.targetFacilityId
        )
      : undefined;

    if (!matchingTarget) {
      matchingTarget = state.batches.find(
        (b) =>
          b.id !== sourceBatch.id &&
          b.facilityId === tr.targetFacilityId &&
          b.genericName.trim().toLowerCase() ===
            tr.genericName.trim().toLowerCase() &&
          b.strength.trim().toLowerCase() === tr.strength.trim().toLowerCase() &&
          b.dosageForm === tr.dosageForm
      );
    }

    if (matchingTarget) {
      resolvedTargetBatchId = matchingTarget.id;
      updatedBatches = state.batches.map((b) => {
        if (b.id === sourceBatch.id) {
          return {
            ...b,
            quantity: Math.max(0, b.quantity - tr.quantity),
          };
        }
        if (b.id === matchingTarget!.id) {
          return {
            ...b,
            quantity: b.quantity + tr.quantity,
            lastVerifiedAt: now,
          };
        }
        return b;
      });
    } else {
      const existingBatchIds = new Set(state.batches.map((b) => b.id));
      let newTargetBatchId = `bat-rcvd-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      while (existingBatchIds.has(newTargetBatchId)) {
        newTargetBatchId = `bat-rcvd-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
      }
      resolvedTargetBatchId = newTargetBatchId;

      updatedBatches = state.batches.map((b) =>
        b.id === sourceBatch.id
          ? {
              ...b,
              quantity: Math.max(0, b.quantity - tr.quantity),
            }
          : b
      );

      const newTargetBatch: MedicineBatch = {
        id: newTargetBatchId,
        batchNumber: sourceBatch.batchNumber,
        genericName: sourceBatch.genericName,
        category: sourceBatch.category,
        strength: sourceBatch.strength,
        dosageForm: sourceBatch.dosageForm,
        facilityId: tr.targetFacilityId,
        quantity: tr.quantity,
        unit: sourceBatch.unit,
        avgDailyConsumption: Math.max(2, Math.round(tr.quantity / 14)),
        unitCostUsd: sourceBatch.unitCostUsd,
        expiryDate: sourceBatch.expiryDate,
        storageRequirement: sourceBatch.storageRequirement,
        storageStatus: sourceBatch.storageStatus,
        packagingStatus: sourceBatch.packagingStatus,
        lastVerifiedAt: now,
      };
      updatedBatches = [...updatedBatches, newTargetBatch];
    }
  }

  const updatedTransfer: TransferRequest = {
    ...tr,
    status: nextStatus,
    approvedBy: nextStatus === 'Approved' ? actor : tr.approvedBy,
    targetBatchId: resolvedTargetBatchId,
    updatedAt: now,
    history: [
      ...tr.history,
      {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        status: nextStatus,
        timestamp: now,
        actor,
        note,
      },
    ],
  };

  const nextState: AppState = {
    ...state,
    batches: updatedBatches,
    transfers: state.transfers.map((item) =>
      item.id === transferId ? updatedTransfer : item
    ),
    activities: appendActivityInState(
      state,
      {
        actor,
        facilityId: tr.targetFacilityId,
        category: 'Transfer',
        summary: `${tr.id} transitioned from ${tr.status} to ${nextStatus} (${tr.quantity} ${tr.unit} ${tr.genericName}).`,
      },
      now
    ),
  };

  return {
    ok: true,
    nextState,
    transfer: updatedTransfer,
    message: `Transfer ${tr.id} updated to ${nextStatus}.`,
  };
}

export interface MatchCandidate {
  id: string;
  surplusBatch: MedicineBatch;
  shortageBatch: MedicineBatch;
  sourceFacility: Facility;
  targetFacility: Facility;
  transferableQty: number;
  requestedQty: number;
  recommendedQty: number;
  estimatedValueUsd: number;
  matchScore: number;
  scoreBreakdown: {
    urgencyPts: number;
    coveragePts: number;
    shelfLifePts: number;
    proximityPts: number;
  };
  distanceUnits: number;
  matchExplanation: string;
  safetyEligibilityText: string;
  alreadyInWorkflow: boolean;
}

export interface RejectedPairReason {
  id: string;
  medicineName: string;
  sourceFacilityName: string;
  targetFacilityName: string;
  sourceSpec: string;
  targetSpec: string;
  reason: string;
}

export interface MatchingResult {
  eligibleMatches: MatchCandidate[];
  rejectedPairs: RejectedPairReason[];
  evaluatedAt: string;
}

function calculateGridDistance(a: Facility, b: Facility): number {
  const dx = a.mapX - b.mapX;
  const dy = a.mapY - b.mapY;
  // Convert fictional 0-100 grid to approximate simulated km (scale 1.2x)
  return Math.round(Math.sqrt(dx * dx + dy * dy) * 1.2);
}

export function runSmartMatching(state: AppState): MatchingResult {
  const facilityMap = new Map(state.facilities.map((f) => [f.id, f]));
  const reservedByBatch = getReservedQuantitiesByBatch(state.transfers);
  const eligibleMatches: MatchCandidate[] = [];
  const rejectedPairs: RejectedPairReason[] = [];

  // Precompute predictions and safety for all batches
  const batchMeta = state.batches.map((batch) => {
    const prediction = calculateStockPrediction(batch);
    const reservedQty = reservedByBatch.get(batch.id) ?? 0;
    const availableTransferableQty = Math.max(
      0,
      prediction.transferableSurplusQty - reservedQty
    );
    return {
      batch,
      prediction,
      reservedQty,
      availableTransferableQty,
      safety: evaluateBatchSafety(batch, state.alerts),
    };
  });

  const surplusPool = batchMeta.filter(
    (item) => item.prediction.isSurplus || item.prediction.transferableSurplusQty > 0
  );
  const shortagePool = batchMeta.filter(
    (item) => item.prediction.classification === 'Critical' || item.prediction.classification === 'Warning'
  );

  for (const sItem of surplusPool) {
    const sFac = facilityMap.get(sItem.batch.facilityId);
    if (!sFac) continue;

    for (const tItem of shortagePool) {
      if (sItem.batch.facilityId === tItem.batch.facilityId) continue;
      const tFac = facilityMap.get(tItem.batch.facilityId);
      if (!tFac) continue;

      const sameGeneric =
        sItem.batch.genericName.trim().toLowerCase() ===
        tItem.batch.genericName.trim().toLowerCase();

      if (!sameGeneric) continue;

      const sameStrength =
        sItem.batch.strength.trim().toLowerCase() ===
        tItem.batch.strength.trim().toLowerCase();
      const sameForm = sItem.batch.dosageForm === tItem.batch.dosageForm;

      // Reject incompatible strength or dosage form
      if (!sameStrength || !sameForm) {
        rejectedPairs.push({
          id: `rej-${sItem.batch.id}-${tItem.batch.id}`,
          medicineName: sItem.batch.genericName,
          sourceFacilityName: sFac.name,
          targetFacilityName: tFac.name,
          sourceSpec: `${sItem.batch.strength} · ${sItem.batch.dosageForm}`,
          targetSpec: `${tItem.batch.strength} · ${tItem.batch.dosageForm}`,
          reason: `Incompatible clinical specification: ${sItem.batch.strength} ${sItem.batch.dosageForm} cannot substitute for ${tItem.batch.strength} ${tItem.batch.dosageForm}.`,
        });
        continue;
      }

      // Enforce batch safety rules on surplus batch
      if (!sItem.safety.eligibleForRedistribution) {
        rejectedPairs.push({
          id: `rej-safe-${sItem.batch.id}-${tItem.batch.id}`,
          medicineName: sItem.batch.genericName,
          sourceFacilityName: sFac.name,
          targetFacilityName: tFac.name,
          sourceSpec: `${sItem.batch.batchNumber} (${sItem.safety.status})`,
          targetSpec: `${tItem.batch.strength} · ${tItem.batch.dosageForm}`,
          reason: `Surplus batch ${sItem.batch.batchNumber} failed safety gate: ${sItem.safety.summaryReason}`,
        });
        continue;
      }

      const transferableQty = sItem.availableTransferableQty;
      const requestedQty = Math.max(10, tItem.prediction.requiredTo14DayBuffer);
      const recommendedQty = Math.min(transferableQty, requestedQty);
      if (recommendedQty <= 0) continue;

      // Transparent weighted scoring (0-100)
      const urgencyPts =
        tItem.prediction.classification === 'Critical'
          ? Math.round(35 - Math.min(3, tItem.prediction.daysOfStock) * 2)
          : Math.round(24 - Math.min(7, tItem.prediction.daysOfStock));

      const coverageRatio = Math.min(1, recommendedQty / requestedQty);
      const coveragePts = Math.round(coverageRatio * 25);

      // Prefer using valid surplus with 30-120d shelf life to prevent wastage, while keeping >= 30d
      const shelfDays = sItem.safety.daysUntilExpiry;
      let shelfLifePts = 14;
      if (shelfDays >= 45 && shelfDays <= 120) shelfLifePts = 20;
      else if (shelfDays > 120 && shelfDays <= 210) shelfLifePts = 17;
      else if (shelfDays >= 30 && shelfDays < 45) shelfLifePts = 16;

      const distanceUnits = calculateGridDistance(sFac, tFac);
      const proximityPts = Math.max(6, Math.round(20 - distanceUnits * 0.14));

      const matchScore = Math.min(99, urgencyPts + coveragePts + shelfLifePts + proximityPts);

      const alreadyInWorkflow = state.transfers.some(
        (tr) =>
          tr.sourceBatchId === sItem.batch.id &&
          tr.targetFacilityId === tItem.batch.facilityId &&
          tr.status !== 'Rejected' &&
          tr.status !== 'Received'
      );

      const reservationNote =
        sItem.reservedQty > 0
          ? ` (${sItem.reservedQty.toLocaleString()} ${sItem.batch.unit} reserved by active transfers)`
          : '';
      const matchExplanation = `${tFac.name} has ${tItem.prediction.daysOfStock} days of ${tItem.batch.genericName} (${tItem.batch.strength} ${tItem.batch.dosageForm}) left (${tItem.prediction.classification}). ${sFac.name} holds ${transferableQty.toLocaleString()} available transferable ${sItem.batch.unit}${reservationNote} expiring in ${shelfDays} days (${sFac.sector} → ${tFac.sector}, ~${distanceUnits} km grid distance).`;

      eligibleMatches.push({
        id: `match-${sItem.batch.id}-${tItem.batch.id}`,
        surplusBatch: sItem.batch,
        shortageBatch: tItem.batch,
        sourceFacility: sFac,
        targetFacility: tFac,
        transferableQty,
        requestedQty,
        recommendedQty,
        estimatedValueUsd: Math.round(recommendedQty * sItem.batch.unitCostUsd * 100) / 100,
        matchScore,
        scoreBreakdown: {
          urgencyPts,
          coveragePts,
          shelfLifePts,
          proximityPts,
        },
        distanceUnits,
        matchExplanation,
        safetyEligibilityText:
          'Eligible (Automated checks passed · Requires authorised human approval)',
        alreadyInWorkflow,
      });
    }
  }

  eligibleMatches.sort((a, b) => b.matchScore - a.matchScore);

  return {
    eligibleMatches,
    rejectedPairs,
    evaluatedAt: new Date().toISOString(),
  };
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const parsed = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T12:00:00');
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimestamp(isoStr: string): string {
  if (!isoStr) return '—';
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return isoStr;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: amount >= 100 ? 0 : 2,
  }).format(amount);
}
