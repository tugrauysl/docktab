import React, { useState, Component } from 'react';
import { DockProvider, useDock } from './context/DockContext';
import Navbar from './components/Navbar';
import DashboardView from './components/Dashboard/DashboardView';
import StacksView from './components/Stacks/StacksView';
import MetricsView from './components/Metrics/MetricsView';
import LogsView from './components/Logs/LogsView';
import AlertsView from './components/Alerts/AlertsView';
import SettingsView from './components/Settings/SettingsView';
import MetricsModal from './components/Metrics/MetricsModal';
import AuthModal from './components/Auth/AuthModal';
import Toast from './components/Toast';
import { AlertCircle, RefreshCw } from 'lucide-react';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('DockTab App Crash Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0E1117] text-[#F0F6FC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#161B22] border border-white/[0.08] rounded p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded bg-[#DC3545]/10 border border-[#DC3545]/30 flex items-center justify-center text-[#DC3545] mx-auto">
              <AlertCircle size={24} />
            </div>
            <h2 className="text-xl font-bold">Arayüz Yüklenirken Bir Hata Oluştu</h2>
            <p className="text-xs text-[#8B949E] font-mono bg-[#0B0E14] p-3 rounded break-all">
              {this.state.error?.message || 'Bilinmeyen arayüz hatası'}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#5CDD8B] hover:bg-[#2ECC71] text-[#0E1117] text-xs font-semibold"
            >
              <RefreshCw size={14} />
              <span>Sayfayı Yenile</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const { activeTab, setActiveTab, authenticated, setupRequired } = useDock();
  const [modalContainerId, setModalContainerId] = useState(null);
  const [modalInitialExpanded, setModalInitialExpanded] = useState(false);
  const [logsInitialContainerId, setLogsInitialContainerId] = useState(null);

  const handleOpenLogs = (container) => {
    setLogsInitialContainerId(container?.id || container?.Id);
    setActiveTab('logs');
  };

  const handleOpenMetrics = (container, expanded = false) => {
    setModalInitialExpanded(Boolean(expanded));
    setModalContainerId(container?.id || container?.Id);
  };

  const showProtectedApp = authenticated && !setupRequired;

  return (
    <div className="min-h-screen bg-[#0E1117] text-[#F0F6FC] flex flex-col font-sans">
      {showProtectedApp && (
        <>
          <Navbar />

          <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-5 lg:p-6">
            {activeTab === 'dashboard' && (
              <DashboardView 
                onOpenLogs={handleOpenLogs} 
                onOpenMetrics={handleOpenMetrics} 
              />
            )}
            {activeTab === 'stacks' && (
              <StacksView 
                onOpenLogs={handleOpenLogs} 
                onOpenMetrics={handleOpenMetrics} 
              />
            )}
            {activeTab === 'metrics' && (
              <MetricsView 
                onOpenMetrics={handleOpenMetrics} 
              />
            )}
            {activeTab === 'logs' && (
              <LogsView 
                initialContainerId={logsInitialContainerId} 
              />
            )}
            {activeTab === 'alerts' && (
              <AlertsView />
            )}
            {activeTab === 'settings' && (
              <SettingsView />
            )}
          </main>

          {/* Metrics & Time-series Modal */}
          {modalContainerId && (
            <MetricsModal 
              containerId={modalContainerId}
              initialExpanded={modalInitialExpanded}
              onOpenLogs={(cont) => {
                setModalContainerId(null);
                setModalInitialExpanded(false);
                handleOpenLogs(cont || { id: modalContainerId });
              }}
              onClose={() => {
                setModalContainerId(null);
                setModalInitialExpanded(false);
              }} 
            />
          )}
        </>
      )}

      {/* Auth Modal (Setup Wizard or Closed-Registration Login) */}
      <AuthModal />

      {/* Toast Notification */}
      <Toast />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DockProvider>
        <AppContent />
      </DockProvider>
    </ErrorBoundary>
  );
}
