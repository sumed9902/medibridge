export type UserRole = 'hospital' | 'admin';

export type NavPage =
  | 'dashboard'
  | 'inventory'
  | 'matching'
  | 'predictions'
  | 'safety'
  | 'transfers'
  | 'map'
  | 'analytics'
  | 'admin';

export type StorageRequirement =
  | 'Room Temp (15–25°C)'
  | 'Refrigerated (2–8°C)'
  | 'Controlled Cool (8–15°C)';

export type StorageStatus =
  | 'Verified'
  | 'Unverified'
  | 'Temperature Excursion';

export type PackagingStatus =
  | 'Intact & Sealed'
  | 'Opened'
  | 'Damaged';

export type DosageForm =
  | 'Vial'
  | 'Tablet'
  | 'Capsule'
  | 'Prefilled Syringe'
  | 'IV Bag'
  | 'Oral Suspension'
  | 'Ampoule';

export type StockClassification = 'Critical' | 'Warning' | 'Healthy';

export type ExpiryClassification = 'Expired' | 'Critical' | 'Approaching' | 'Healthy';

export type SafetyStatus = 'PASS' | 'REVIEW' | 'BLOCKED';

export type TransferStatus =
  | 'Suggested'
  | 'Pending Approval'
  | 'Approved'
  | 'Dispatched'
  | 'Received'
  | 'Rejected';

export interface Facility {
  id: string;
  name: string;
  code: string;
  sector: string;
  facilityType: string;
  bedCount: number;
  coordinator: string;
  contactExt: string;
  mapX: number; // 0-100 fictional grid X
  mapY: number; // 0-100 fictional grid Y
}

export interface MedicineBatch {
  id: string;
  batchNumber: string;
  genericName: string;
  category: string;
  strength: string;
  dosageForm: DosageForm;
  facilityId: string;
  quantity: number;
  unit: string;
  avgDailyConsumption: number;
  unitCostUsd: number;
  expiryDate: string; // YYYY-MM-DD
  storageRequirement: StorageRequirement;
  storageStatus: StorageStatus;
  packagingStatus: PackagingStatus;
  lastVerifiedAt: string;
  manualReview?: {
    decision: 'Verified' | 'Hold for Inspection' | 'Quarantined';
    reviewerName: string;
    reviewerRole: string;
    notes: string;
    reviewedAt: string;
  };
}

export interface QualityAlert {
  id: string;
  batchNumber: string;
  genericName: string;
  severity: 'Recall' | 'Quality Advisory' | 'Storage Alert';
  title: string;
  description: string;
  issuedDate: string;
  active: boolean;
}

export interface TransferHistoryEvent {
  id: string;
  status: TransferStatus;
  timestamp: string;
  actor: string;
  note: string;
}

export interface TransferRequest {
  id: string;
  sourceBatchId: string;
  sourceFacilityId: string;
  targetFacilityId: string;
  targetBatchId?: string;
  genericName: string;
  strength: string;
  dosageForm: DosageForm;
  unit: string;
  quantity: number;
  estimatedValueUsd: number;
  matchScore: number;
  matchExplanation: string;
  status: TransferStatus;
  requestedBy: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
  history: TransferHistoryEvent[];
}

export interface ActivityEntry {
  id: string;
  timestamp: string;
  actor: string;
  facilityId?: string;
  category: 'Inventory' | 'Matching' | 'Safety' | 'Transfer' | 'Admin';
  summary: string;
}

export interface MonthlyImpactPoint {
  month: string;
  transfersCompleted: number;
  unitsRedistributed: number;
  valueRecoveredUsd: number;
}

export interface AppState {
  hasEnteredDemo: boolean;
  role: UserRole;
  activeFacilityId: string;
  facilities: Facility[];
  batches: MedicineBatch[];
  alerts: QualityAlert[];
  transfers: TransferRequest[];
  activities: ActivityEntry[];
  historicalImpact: MonthlyImpactPoint[];
  lastMatchRunAt: string | null;
}
