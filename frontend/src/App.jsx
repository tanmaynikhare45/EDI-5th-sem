import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import AIHealthCompassPage from './pages/AIHealthCompassPage';
import AyurvedicInsightsPage from './pages/AyurvedicInsightsPage';
import FitnessWellnessPage from './pages/FitnessWellnessPage';
import KnowledgeHubPage from './pages/KnowledgeHubPage';
import DoshaQuizPage from './pages/DoshaQuizPage';
import ProfilePage from './pages/ProfilePage';
import HealthRiskAssessmentPage from './pages/HealthRiskAssessmentPage';
import HealthRiskResultPage from './pages/HealthRiskResultPage';
import WellnessHubPage from './pages/WellnessHubPage';
import FoodNutritionAnalyzerPage from './pages/FoodNutritionAnalyzerPage';
import PersonalizedWellnessPlanPage from './pages/PersonalizedWellnessPlanPage';
import AIHealthReportPage from './pages/AIHealthReportPage';
import HealthInsightsPage from './pages/HealthInsightsPage';
import MedicalRecordsPage from './pages/MedicalRecordsPage';
import HealthTimelinePage from './pages/HealthTimelinePage';
import AIAssistantPage from './pages/AIAssistantPage';
import XrayResearchPage from './pages/XrayResearchPage';
import AyurvedicWellnessPage from './pages/AyurvedicWellnessPage';

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  
  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }
  
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  
  return children;
};

const PublicRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  
  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }
  
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  
  return children;
};

const AppContent = () => {
  const { isAuthenticated } = useAuth();
  
  return (
    <Routes>
      <Route path="/login" element={
        <PublicRoute>
          <LoginPage />
        </PublicRoute>
      } />
      
      <Route path="/" element={
        <ProtectedRoute>
          <HomePage />
        </ProtectedRoute>
      } />
      
      <Route path="/ai-health-compass" element={
        <ProtectedRoute>
          <AIHealthCompassPage />
        </ProtectedRoute>
      } />
      
      <Route path="/health-risk-assessment" element={
        <ProtectedRoute>
          <HealthRiskAssessmentPage />
        </ProtectedRoute>
      } />

      <Route path="/health-risk-assessment/result" element={
        <ProtectedRoute>
          <HealthRiskResultPage />
        </ProtectedRoute>
      } />

      <Route path="/health-insights" element={
        <ProtectedRoute>
          <HealthInsightsPage />
        </ProtectedRoute>
      } />

      <Route path="/ayurvedic-insights" element={
        <ProtectedRoute>
          <AyurvedicInsightsPage />
        </ProtectedRoute>
      } />
      
      <Route path="/fitness-wellness" element={
        <ProtectedRoute>
          <FitnessWellnessPage />
        </ProtectedRoute>
      } />
      
      <Route path="/knowledge-hub" element={
        <ProtectedRoute>
          <KnowledgeHubPage />
        </ProtectedRoute>
      } />
      
      <Route path="/dosha-quiz" element={
        <ProtectedRoute>
          <DoshaQuizPage />
        </ProtectedRoute>
      } />
      
      <Route path="/profile" element={
        <ProtectedRoute>
          <ProfilePage />
        </ProtectedRoute>
      } />

      <Route path="/wellness" element={
        <ProtectedRoute>
          <WellnessHubPage />
        </ProtectedRoute>
      } />

      <Route path="/wellness/food-analyzer" element={
        <ProtectedRoute>
          <FoodNutritionAnalyzerPage />
        </ProtectedRoute>
      } />

      <Route path="/wellness/plan" element={
        <ProtectedRoute>
          <PersonalizedWellnessPlanPage />
        </ProtectedRoute>
      } />

      <Route path="/wellness/report" element={
        <ProtectedRoute>
          <AIHealthReportPage />
        </ProtectedRoute>
      } />

      <Route path="/medical-records" element={
        <ProtectedRoute>
          <MedicalRecordsPage />
        </ProtectedRoute>
      } />

      <Route path="/health-timeline" element={
        <ProtectedRoute>
          <HealthTimelinePage />
        </ProtectedRoute>
      } />

      <Route path="/ai-assistant" element={
        <ProtectedRoute>
          <AIAssistantPage />
        </ProtectedRoute>
      } />

      <Route path="/xray-research" element={
        <ProtectedRoute>
          <XrayResearchPage />
        </ProtectedRoute>
      } />

      <Route path="/ayurvedic-wellness" element={
        <ProtectedRoute>
          <AyurvedicWellnessPage />
        </ProtectedRoute>
      } />
      
      <Route path="*" element={<Navigate to={isAuthenticated ? "/" : "/login"} replace />} />
    </Routes>
  );
};

function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <Router>
            <AppContent />
          </Router>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;