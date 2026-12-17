import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminView } from './components/AdminView';
import { AnalyticsView } from './components/AnalyticsView';
import { AppShell } from './components/AppShell';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { MatchingView } from './components/MatchingView';
import { NetworkMapView } from './components/NetworkMapView';
import { PredictionsView } from './components/PredictionsView';
import { SafetyView } from './components/SafetyView';
import { ConfirmDialog, ToastBanner, ToastMessage } from './components/SharedUI';
import { TransfersView } from './components/TransfersView';
import { WelcomeScreen } from './components/WelcomeScreen';
import {
  ActivityEntry,
  AppState,
  MedicineBatch,
  NavPage,
  QualityAlert,
  TransferStatus,
  UserRole,
} from './types';
import {
  MatchCandidate,
  createTransferRequestInState,
  evaluateBatchSafety,
  transitionTransferInState,
} from './utils/calculations';
import { loadAppState, resetAppState, saveAppState } from './utils/storage';

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const latestStateRef = useRef<AppState>(state);
  const [activePage, setActivePage] = useState<NavPage>(() =>
    state.role === 'admin' ? 'admin' : 'dashboard'
  );
  const [safetyInspectBatchId, setSafetyInspectBatchId] = useState<string | null>(
    null
  );
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    latestStateRef.current = state;
    saveAppState(state);
  }, [state]);

  const showToast = useCallback(
    (type: ToastMessage['type'], message: string) => {
      const id = `toast-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      setToast({ id, type, message });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4500);
    },
    []
  );

  const appendActivity = (
    prev: AppState,
    entry: Omit<ActivityEntry, 'id' | 'timestamp'>
  ): ActivityEntry[] => {
    const newAct: ActivityEntry = {
      id: `act-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    return [newAct, ...prev.activities].slice(0, 40);
  };

  const handleEnterDemo = (role: UserRole, facilityId: string) => {
    setState((prev) => {
      const next = {
        ...prev,
        hasEnteredDemo: true,
        role,
        activeFacilityId: facilityId,
      };
      latestStateRef.current = next;
      return next;
    });
    setActivePage(role === 'admin' ? 'admin' : 'dashboard');
  };

  const handleSwitchRole = (role: UserRole) => {
    setState((prev) => {
      const next = { ...prev, role };
      latestStateRef.current = next;
      return next;
    });
    showToast(
      'info',
      `Switched to ${
        role === 'admin' ? 'Network Administrator' : 'Hospital User'
      } demo view.`
    );
  };

  const handleChangeFacility = (facilityId: string) => {
    setState((prev) => {
      const next = { ...prev, activeFacilityId: facilityId };
      latestStateRef.current = next;
      return next;
    });
  };

  const handleAddBatch = (
    newBatchData: Omit<MedicineBatch, 'id' | 'lastVerifiedAt'>
  ) => {
    const batch: MedicineBatch = {
      ...newBatchData,
      id: `bat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      lastVerifiedAt: new Date().toISOString(),
    };
    setState((prev) => {
      const next = {
        ...prev,
        batches: [batch, ...prev.batches],
        activities: appendActivity(prev, {
          actor:
            prev.role === 'admin'
              ? 'Network Administrator'
              : prev.facilities.find((f) => f.id === prev.activeFacilityId)
                  ?.coordinator || 'Hospital User',
          facilityId: batch.facilityId,
          category: 'Inventory' as const,
          summary: `Added batch ${batch.batchNumber} (${batch.genericName} ${batch.strength}, ${batch.quantity} ${batch.unit}).`,
        }),
      };
      latestStateRef.current = next;
      return next;
    });
    showToast('success', `Added batch ${batch.batchNumber} to demo inventory.`);
  };

  const handleUpdateBatch = (updated: MedicineBatch) => {
    setState((prev) => {
      const next = {
        ...prev,
        batches: prev.batches.map((b) => (b.id === updated.id ? updated : b)),
        activities: appendActivity(prev, {
          actor:
            prev.role === 'admin'
              ? 'Network Administrator'
              : prev.facilities.find((f) => f.id === updated.facilityId)
                  ?.coordinator || 'Hospital User',
          facilityId: updated.facilityId,
          category: 'Inventory' as const,
          summary: `Updated batch ${updated.batchNumber} (${updated.genericName}: ${updated.quantity} ${updated.unit}).`,
        }),
      };
      latestStateRef.current = next;
      return next;
    });
    showToast('success', `Saved changes to batch ${updated.batchNumber}.`);
  };

  const handleDeleteBatch = (batchId: string) => {
    const targetBatch = latestStateRef.current.batches.find(
      (b) => b.id === batchId
    );
    setState((prev) => {
      const target = prev.batches.find((b) => b.id === batchId);
      const next = {
        ...prev,
        batches: prev.batches.filter((b) => b.id !== batchId),
        activities: target
          ? appendActivity(prev, {
              actor: 'Hospital User (Demo)',
              facilityId: target.facilityId,
              category: 'Inventory' as const,
              summary: `Removed batch ${target.batchNumber} (${target.genericName}) from demo inventory.`,
            })
          : prev.activities,
      };
      latestStateRef.current = next;
      return next;
    });
    showToast(
      'info',
      `Deleted batch ${targetBatch?.batchNumber || ''} from demo inventory.`
    );
  };

  const handleSaveManualReview = (
    batchId: string,
    review: NonNullable<MedicineBatch['manualReview']>
  ) => {
    const targetBatch = latestStateRef.current.batches.find(
      (b) => b.id === batchId
    );
    setState((prev) => {
      const target = prev.batches.find((b) => b.id === batchId);
      const next = {
        ...prev,
        batches: prev.batches.map((b) =>
          b.id === batchId
            ? {
                ...b,
                manualReview: review,
                lastVerifiedAt: review.reviewedAt,
              }
            : b
        ),
        activities: target
          ? appendActivity(prev, {
              actor: review.reviewerName,
              facilityId: target.facilityId,
              category: 'Safety' as const,
              summary: `Manual safety review on ${target.batchNumber}: ${review.decision} — ${review.notes}`,
            })
          : prev.activities,
      };
      latestStateRef.current = next;
      return next;
    });
    showToast(
      'success',
      `Recorded manual review (${review.decision}) for batch ${
        targetBatch?.batchNumber || ''
      }.`
    );
  };

  const handleMarkMatchRun = () => {
    setState((prev) => {
      const next = {
        ...prev,
        lastMatchRunAt: new Date().toISOString(),
        activities: appendActivity(prev, {
          actor: 'Smart Matching Engine',
          category: 'Matching' as const,
          summary:
            'Re-evaluated live inventory for eligible surplus-to-shortage matches.',
        }),
      };
      latestStateRef.current = next;
      return next;
    });
    showToast('success', 'Smart matching scan completed across live demo inventory.');
  };

  const handleCreateTransferRequest = (
    match: MatchCandidate,
    customQty: number
  ) => {
    const outcome = createTransferRequestInState(
      latestStateRef.current,
      match,
      customQty
    );
    if (!outcome.ok) {
      showToast('error', outcome.error);
      return;
    }

    latestStateRef.current = outcome.nextState;
    setState((prev) => {
      const rechecked = createTransferRequestInState(prev, match, customQty);
      if (!rechecked.ok) {
        return prev;
      }
      latestStateRef.current = rechecked.nextState;
      return rechecked.nextState;
    });
    showToast('success', outcome.message);
  };

  const handleTransitionTransfer = (
    transferId: string,
    nextStatus: TransferStatus,
    actor: string,
    note: string
  ) => {
    const outcome = transitionTransferInState(
      latestStateRef.current,
      transferId,
      nextStatus,
      actor,
      note
    );
    if (!outcome.ok) {
      showToast('error', outcome.error);
      return;
    }

    latestStateRef.current = outcome.nextState;
    setState((prev) => {
      const rechecked = transitionTransferInState(
        prev,
        transferId,
        nextStatus,
        actor,
        note
      );
      if (!rechecked.ok) {
        return prev;
      }
      latestStateRef.current = rechecked.nextState;
      return rechecked.nextState;
    });
    showToast('success', outcome.message);
  };

  const handleToggleAlertActive = (alertId: string) => {
    const targetAlert = latestStateRef.current.alerts.find(
      (a) => a.id === alertId
    );
    setState((prev) => {
      const alert = prev.alerts.find((a) => a.id === alertId);
      const next = {
        ...prev,
        alerts: prev.alerts.map((a) =>
          a.id === alertId ? { ...a, active: !a.active } : a
        ),
        activities: alert
          ? appendActivity(prev, {
              actor: 'Network Administrator (Demo)',
              category: 'Admin' as const,
              summary: `${alert.active ? 'Resolved' : 'Reopened'} safety alert for batch ${alert.batchNumber} (${alert.title}).`,
            })
          : prev.activities,
      };
      latestStateRef.current = next;
      return next;
    });
    showToast(
      'info',
      `${targetAlert?.active ? 'Resolved' : 'Reopened'} safety alert ${
        targetAlert?.batchNumber || ''
      }.`
    );
  };

  const handleAddAlert = (
    alertData: Omit<QualityAlert, 'id' | 'issuedDate' | 'active'>
  ) => {
    const newAlert: QualityAlert = {
      ...alertData,
      id: `alt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      issuedDate: new Date().toISOString().split('T')[0],
      active: true,
    };
    setState((prev) => {
      const next = {
        ...prev,
        alerts: [newAlert, ...prev.alerts],
        activities: appendActivity(prev, {
          actor: 'Network Administrator (Demo)',
          category: 'Safety' as const,
          summary: `Issued ${newAlert.severity} for batch ${newAlert.batchNumber}: ${newAlert.title}`,
        }),
      };
      latestStateRef.current = next;
      return next;
    });
    showToast(
      'success',
      `Published ${newAlert.severity} for batch ${newAlert.batchNumber}.`
    );
  };

  const handleResetDemo = () => {
    const fresh = resetAppState(true);
    latestStateRef.current = fresh;
    setState(fresh);
    setResetConfirmOpen(false);
    setActivePage(fresh.role === 'admin' ? 'admin' : 'dashboard');
    showToast('info', 'Demo dataset reset to original seeded records.');
  };

  const pendingApprovalCount = useMemo(
    () => state.transfers.filter((t) => t.status === 'Pending Approval').length,
    [state.transfers]
  );

  const urgentSafetyCount = useMemo(
    () =>
      state.batches.filter(
        (b) => evaluateBatchSafety(b, state.alerts).status !== 'PASS'
      ).length,
    [state.batches, state.alerts]
  );

  if (!state.hasEnteredDemo) {
    return (
      <WelcomeScreen
        facilities={state.facilities}
        initialRole={state.role}
        initialFacilityId={state.activeFacilityId}
        onEnterDemo={handleEnterDemo}
      />
    );
  }

  return (
    <>
      <AppShell
        activePage={activePage}
        onNavigate={setActivePage}
        role={state.role}
        onSwitchRole={handleSwitchRole}
        facilities={state.facilities}
        activeFacilityId={state.activeFacilityId}
        onChangeFacility={handleChangeFacility}
        onRequestResetDemo={() => setResetConfirmOpen(true)}
        onExitToWelcome={() =>
          setState((prev) => ({ ...prev, hasEnteredDemo: false }))
        }
        pendingApprovalCount={pendingApprovalCount}
        urgentAlertCount={urgentSafetyCount}
      >
        {activePage === 'dashboard' && (
          <DashboardView
            state={state}
            onNavigate={setActivePage}
            onInspectBatchSafety={(batchId) => {
              setSafetyInspectBatchId(batchId);
              setActivePage('safety');
            }}
          />
        )}

        {activePage === 'inventory' && (
          <InventoryView
            state={state}
            onAddBatch={handleAddBatch}
            onUpdateBatch={handleUpdateBatch}
            onDeleteBatch={handleDeleteBatch}
            onInspectSafety={(batchId) => {
              setSafetyInspectBatchId(batchId);
              setActivePage('safety');
            }}
          />
        )}

        {activePage === 'matching' && (
          <MatchingView
            state={state}
            onCreateTransferRequest={handleCreateTransferRequest}
            onMarkMatchRun={handleMarkMatchRun}
            onGoToTransfers={() => setActivePage('transfers')}
          />
        )}

        {activePage === 'predictions' && (
          <PredictionsView
            state={state}
            onGoToMatching={() => setActivePage('matching')}
          />
        )}

        {activePage === 'safety' && (
          <SafetyView
            state={state}
            initialBatchId={safetyInspectBatchId}
            onSaveManualReview={handleSaveManualReview}
          />
        )}

        {activePage === 'transfers' && (
          <TransfersView
            state={state}
            onTransitionTransfer={handleTransitionTransfer}
          />
        )}

        {activePage === 'map' && (
          <NetworkMapView
            state={state}
            onGoToInventory={() => setActivePage('inventory')}
            onGoToTransfers={() => setActivePage('transfers')}
          />
        )}

        {activePage === 'analytics' && <AnalyticsView state={state} />}

        {activePage === 'admin' && (
          <AdminView
            state={state}
            onTransitionTransfer={handleTransitionTransfer}
            onToggleAlertActive={handleToggleAlertActive}
            onAddAlert={handleAddAlert}
            onNavigate={setActivePage}
          />
        )}
      </AppShell>

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset Demonstration Data?"
        description="This will erase any batches, reviews, alerts, or transfers you modified in this browser and restore the initial seeded demonstration dataset."
        confirmLabel="Reset Demo Data"
        destructive
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={handleResetDemo}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}
