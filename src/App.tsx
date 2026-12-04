import { Routes, Route, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';

// Workspace & Transformation Pages
import DashboardPage from './pages/DashboardPage';
import WorkspacePage from './pages/WorkspacePage';
import ArchitectureExplorerPage from './pages/ArchitectureExplorerPage';
import EvidenceExplorerPage from './pages/EvidenceExplorerPage';
import RepositoryQAPage from './pages/RepositoryQAPage';
import ReportStudioPage from './pages/ReportStudioPage';
import SettingsPage from './pages/SettingsPage';

// Standard Workflow Pages (Preserved)
import RepoSelectionPage from './pages/RepoSelectionPage';
import FormatControlPage from './pages/FormatControlPage';
import AITonePage from './pages/AITonePage';
import AIPreviewPage from './pages/AIPreviewPage';
import AnalyticsPage from './pages/AnalyticsPage';
import FinalPreviewPage from './pages/FinalPreviewPage';
import ExportPage from './pages/ExportPage';
import ScrollToTop from './components/scrolltotop';

// Components
import Navbar from './components/Navbar';
import Footer from './components/Footer';

function App() {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      <Navbar />

      <AnimatePresence mode="wait">
        <motion.main
          key={location.pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
          className="flex-1 min-h-[calc(100vh-4rem)]"
        >
          <ScrollToTop />
          <Routes>
            {/* Developer Workspace Routes */}
            <Route path="/" element={<DashboardPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/workspace" element={<WorkspacePage />} />
            <Route path="/architecture" element={<ArchitectureExplorerPage />} />
            <Route path="/evidence" element={<EvidenceExplorerPage />} />
            <Route path="/qa" element={<RepositoryQAPage />} />
            <Route path="/reports" element={<ReportStudioPage />} />
            <Route path="/settings" element={<SettingsPage />} />

            {/* Preserved Workflow Routes */}
            <Route path="/repos" element={<RepoSelectionPage />} />
            <Route path="/format" element={<FormatControlPage />} />
            <Route path="/ai-tone" element={<AITonePage />} />
            <Route path="/ai-preview" element={<AIPreviewPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/preview" element={<FinalPreviewPage />} />
            <Route path="/export" element={<ExportPage />} />
          </Routes>
        </motion.main>
      </AnimatePresence>

      <Footer />
    </div>
  );
}

export default App;
