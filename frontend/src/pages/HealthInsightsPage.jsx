import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Header } from '../components/layout/Header';
import navLinks from '../data/navLinks';
import DNAHelixBackground from '../components/features/DNAHelixBackground';
import { useLanguage } from '../context/LanguageContext';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { History, Loader2, Trash2 } from 'lucide-react';

const POPULAR_SYMPTOMS = [
  'bloating',
  'gas',
  'abdominal fullness',
  'migraine',
  'headache',
  'fever',
  'chills',
  'nausea',
  'vomiting',
  'dry cough',
  'sore throat',
  'throat irritation',
  'acid reflux',
  'heartburn',
  'fatigue',
  'tiredness',
  'low energy',
  'difficulty falling asleep',
  'mild joint pain',
  'stiffness',
  'muscle soreness',
  'constipation',
  'hard stools',
  'dry skin',
  'acne',
  'nasal congestion',
  'sneezing',
  'stress',
  'irritability',
  'dizziness'
];

const SYMPTOM_CATEGORIES = {
  'Popular': [
    'bloating', 'gas', 'acid reflux', 'headache', 'migraine', 'fever',
    'dry cough', 'sore throat', 'fatigue', 'constipation', 'acne', 'dry skin',
    'stress', 'dizziness', 'mild joint pain'
  ],
  'Digestion': [
    'bloating', 'gas', 'abdominal fullness', 'acid reflux', 'heartburn',
    'constipation', 'hard stools', 'nausea', 'vomiting'
  ],
  'Head & Mind': [
    'headache', 'migraine', 'stress', 'irritability', 'dizziness',
    'difficulty falling asleep', 'low energy'
  ],
  'Cold & Throat': [
    'fever', 'chills', 'dry cough', 'sore throat', 'throat irritation',
    'nasal congestion', 'sneezing'
  ],
  'Skin & Hair': [
    'acne', 'dry skin', 'skin rash', 'itching', 'skin redness',
    'scaling', 'pigmentation'
  ],
  'Muscles & Body': [
    'fatigue', 'tiredness', 'low energy', 'mild joint pain', 'stiffness',
    'muscle soreness'
  ]
};

const AGE_OPTIONS = [
  { id: 'young adult', label: 'Young Adult (18 – 35)', desc: 'Active metabolism, Pitta/Vata phase', icon: '🌱' },
  { id: 'general adult', label: 'General Adult (36 – 50)', desc: 'Balanced constitution & lifestyle', icon: '🌿' },
  { id: 'middle-aged', label: 'Middle-Aged (51 – 64)', desc: 'Metabolic shifts & transition', icon: '🍂' },
  { id: 'older adult', label: 'Older Adult (65+)', desc: 'Vata predominant, restorative care', icon: '🍁' },
];

const DURATION_OPTIONS = [
  { id: 'acute', label: 'Acute (< 1 week)', desc: 'Recent sudden onset', icon: '⏱️' },
  { id: 'acute/recurrent', label: 'Acute / Recurrent', desc: 'Frequent flare episodes', icon: '🔄' },
  { id: 'chronic', label: 'Chronic (> 3 months)', desc: 'Persistent condition', icon: '⏳' },
  { id: 'recurrent', label: 'Recurrent', desc: 'Intermittent returns', icon: '🔁' },
];

const SEVERITY_OPTIONS = [
  { id: 'mild', label: 'Mild', desc: 'Manageable with self & home care', badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300', dotColor: 'bg-emerald-500' },
  { id: 'mild-to-moderate', label: 'Mild to Moderate', desc: 'Noticeable discomfort affecting day', badgeColor: 'bg-amber-100 text-amber-800 border-amber-300', dotColor: 'bg-amber-500' },
  { id: 'moderate', label: 'Moderate', desc: 'Significantly disrupts routine', badgeColor: 'bg-rose-100 text-rose-800 border-rose-300', dotColor: 'bg-rose-500' },
];

export default function HealthInsightsPage() {
  const { t } = useLanguage();
  const { isAuthenticated } = useAuth();
  const storedToken = localStorage.getItem('ayu_token') || '';
  const canViewHistory = isAuthenticated && storedToken && !storedToken.startsWith('mock-');

  // Form states
  const [selectedSymptoms, setSelectedSymptoms] = useState(['bloating', 'gas']);
  const [symptomInput, setSymptomInput] = useState('');
  const [availableSymptoms, setAvailableSymptoms] = useState(POPULAR_SYMPTOMS);
  const [activeCategory, setActiveCategory] = useState('Popular');
  const [ageGroup, setAgeGroup] = useState('general adult');
  const [conditionType, setConditionType] = useState('acute/recurrent');
  const [severity, setSeverity] = useState('mild');

  // UI / Prediction states
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [selectedHistoryId, setSelectedHistoryId] = useState(null);
  const [deletingHistoryId, setDeletingHistoryId] = useState(null);

  const refreshHistory = useCallback(async () => {
    if (!canViewHistory) {
      setHistoryItems([]);
      setHistoryLoading(false);
      return;
    }
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const response = await api.get('/health-insights/history');
      setHistoryItems(Array.isArray(response.data?.insights) ? response.data.insights : []);
    } catch (err) {
      setHistoryError(err.response?.data?.message || 'Unable to load your saved insights.');
    } finally {
      setHistoryLoading(false);
    }
  }, [canViewHistory]);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  // Fetch vocabulary on mount
  useEffect(() => {
    const fetchOptionsAndMeta = async () => {
      try {
        const optRes = await api.get('/health-insights/options').catch(() => null);
        if (optRes?.data?.symptoms) {
          setAvailableSymptoms(optRes.data.symptoms);
        }
      } catch {
        // Fallback uses defaults
      }
    };
    fetchOptionsAndMeta();
  }, []);

  const handleAddSymptom = (sym) => {
    const clean = sym.trim().toLowerCase();
    if (clean && !selectedSymptoms.includes(clean)) {
      setSelectedSymptoms((prev) => [...prev, clean]);
      setSymptomInput('');
      setError(null);
    }
  };

  const handleRemoveSymptom = (sym) => {
    setSelectedSymptoms((prev) => prev.filter((s) => s !== sym));
  };

  const handleClearAllSymptoms = () => {
    setSelectedSymptoms([]);
    setError(null);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (symptomInput.trim()) {
        handleAddSymptom(symptomInput);
      }
    }
  };

  const handleAnalyze = async () => {
    if (selectedSymptoms.length === 0) {
      setError('Please select or enter at least one symptom to analyze.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await api.post(
        '/health-insights/predict',
        {
          symptoms: selectedSymptoms,
          age_group: ageGroup,
          condition_type: conditionType,
          severity: severity,
        },
        { timeout: 60000 }
      );

      if (response.data?.success) {
        setPrediction(response.data);
        setSelectedHistoryId(null);
        refreshHistory();
        setActiveTab('all');
        setTimeout(() => {
          const el = document.getElementById('prediction-results-view');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      } else {
        setError(response.data?.error || 'Unable to generate health assessment.');
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Failed to connect to Health Insights service. Please ensure the backend server is running.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectHistory = (item) => {
    setPrediction(item.prediction);
    setSelectedHistoryId(item._id);
    setActiveTab('all');
    document.getElementById('prediction-results-view')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleDeleteHistory = async (id) => {
    if (!window.confirm('Delete this saved Health Insight? This cannot be undone.')) return;
    setDeletingHistoryId(id);
    setHistoryError('');
    try {
      await api.delete(`/health-insights/history/${id}`);
      setHistoryItems((items) => items.filter((item) => item._id !== id));
      if (selectedHistoryId === id) {
        setSelectedHistoryId(null);
        setPrediction(null);
      }
    } catch (err) {
      setHistoryError(err.response?.data?.message || 'Unable to delete this saved insight.');
    } finally {
      setDeletingHistoryId(null);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleAnalyze();
  };

  const handleCopySummary = () => {
    if (!prediction) return;
    const dosText = prediction.what_to_do?.length
      ? prediction.what_to_do.map((d, i) => `${i + 1}. ${d}`).join('\n')
      : 'General supportive care and rest.';
    const dontsText = prediction.what_not_to_do?.length
      ? prediction.what_not_to_do.map((d, i) => `${i + 1}. ${d}`).join('\n')
      : 'Avoid cold, heavy, fried foods and unguided self-medication.';

    let productsText = '';
    if (prediction.product_recommendations?.length > 0) {
      productsText = '\n\n[RECOMMENDED PRODUCTS TO USE]\n' +
        prediction.product_recommendations.map((p, i) =>
          `${i + 1}. ${p.name} (${p.type}) [${p.otc ? 'OTC' : 'Rx'}]\n   Active: ${p.key_ingredient}\n   Benefit: ${p.benefit}\n   Usage: ${p.usage_tip}`
        ).join('\n');
    }

    const summary = `AyuCare Integrative Health Assessment & Care Plan
=====================================================
Condition: ${prediction.predicted_condition} (${prediction.confidence_score}% Match)
Constitutional Dosha: ${prediction.dosha_association} | Category: ${prediction.category}
Summary: ${prediction.description}

[ACTION PLAN: WHAT TO DO (DO'S)]
${dosText}

[CRITICAL WARNINGS: WHAT NOT TO DO (DON'TS)]
${dontsText}

[OUTPUT 1: AYURVEDIC REMEDIES & FORMULATIONS]
- Constitutional Perspective: ${prediction.ayurvedic_insights?.perspective || 'N/A'}
- Recommended Herbs: ${prediction.ayurvedic_insights?.herbs || 'N/A'}
- Classical Formulations: ${prediction.ayurvedic_insights?.formulations || 'N/A'}
- Home Remedies: ${prediction.ayurvedic_insights?.home_remedies || 'N/A'}
- Diet to Favor: ${prediction.ayurvedic_insights?.foods_to_consider || prediction.ayurvedic_insights?.diet_recommendation || 'N/A'}
- Diet to Limit: ${prediction.ayurvedic_insights?.foods_to_limit || 'N/A'}
- Yoga & Pranayama: ${prediction.ayurvedic_insights?.yoga_pranayama || 'N/A'}
- Lifestyle (Dinacharya): ${prediction.ayurvedic_insights?.lifestyle || 'N/A'}

[OUTPUT 2: MODERN MEDICINE & CLINICAL CARE]
- Suggested Medicines: ${prediction.modern_medical_insights?.suggested_medicines || 'N/A'}
- Pharmacological Class: ${prediction.modern_medical_insights?.medicine_class || 'N/A'}
- Therapeutic Purpose: ${prediction.modern_medical_insights?.medicine_purpose || 'N/A'}
- Prescription Required: ${prediction.modern_medical_insights?.prescription_required ? 'Yes (Doctor Rx)' : 'No (OTC / Supportive)'}
- Precautions: ${prediction.modern_medical_insights?.precautions || 'N/A'}
- Side Effects: ${prediction.modern_medical_insights?.common_side_effects || 'N/A'}
- Supportive Care: ${prediction.modern_medical_insights?.supportive_care || 'N/A'}
- Diagnostic Tests: ${prediction.modern_medical_insights?.diagnostic_tests || 'N/A'}
- Red Flag Warnings: ${prediction.safety_and_triage?.red_flag_symptoms || 'N/A'}${productsText}
`;
    navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const getDoshaBadgeColor = (dosha) => {
    const d = (dosha || '').toLowerCase();
    if (d.includes('vata')) return 'bg-amber-100 text-amber-900 border-amber-300 ring-amber-200';
    if (d.includes('pitta')) return 'bg-rose-100 text-rose-900 border-rose-300 ring-rose-200';
    if (d.includes('kapha')) return 'bg-emerald-100 text-emerald-900 border-emerald-300 ring-emerald-200';
    return 'bg-teal-100 text-teal-900 border-teal-300 ring-teal-200';
  };

  const displayedTokens = (SYMPTOM_CATEGORIES[activeCategory] || availableSymptoms).slice(0, 18);

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50/60 via-slate-50 to-emerald-50/50 text-slate-800 font-sans selection:bg-teal-100 selection:text-teal-900">
      <Header logoSrc="/AyuCare_Logo.png" navItems={navLinks} logoHeight="h-12" />

      <div className="relative overflow-hidden">
        <DNAHelixBackground />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
          
          {/* Hero Banner */}
          <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-12">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-teal-100/90 border border-teal-300/80 text-teal-900 text-xs sm:text-sm font-semibold tracking-wide mb-4 shadow-sm backdrop-blur-md">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-600 animate-pulse" />
              {t('healthInsights.subtitle') || 'Integrative Health Intelligence • Dual Ayurvedic & Clinical Guidance'}
            </div>
            
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-slate-900 tracking-tight font-rajdhani">
              <span className="bg-gradient-to-r from-teal-700 via-emerald-600 to-teal-800 bg-clip-text text-transparent">{t('healthInsights.title') || 'Personalized Health Insights'}</span>
            </h1>
            
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
              {t('healthInsights.heroDesc') || 'Enter your symptoms to receive two comprehensive clinical protocols simultaneously.'}
            </p>

            {/* Quick feature pills */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5 text-xs text-slate-600">
              <span className="px-3 py-1 rounded-full bg-white/80 border border-slate-200 shadow-2xs font-medium flex items-center gap-1.5">
                <span>🌿</span> Classical Formulations
              </span>
              <span className="px-3 py-1 rounded-full bg-white/80 border border-slate-200 shadow-2xs font-medium flex items-center gap-1.5">
                <span>💊</span> Generic Drugs &amp; OTC
              </span>
              <span className="px-3 py-1 rounded-full bg-white/80 border border-slate-200 shadow-2xs font-medium flex items-center gap-1.5">
                <span>⚡</span> Pathya &amp; Apathya (Do&rsquo;s/Don&rsquo;ts)
              </span>
              <span className="px-3 py-1 rounded-full bg-white/80 border border-slate-200 shadow-2xs font-medium flex items-center gap-1.5">
                <span>🛍️</span> Skincare Product Recommendations
              </span>
            </div>
          </div>

          {/* Main 2-Column Responsive Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            {/* ========================================================================= */}
            {/* LEFT COLUMN: SYMPTOM ASSESSMENT INPUT FORM                                */}
            {/* ========================================================================= */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
              <div className="bg-white/95 backdrop-blur-xl rounded-3xl p-6 sm:p-7 shadow-xl border border-slate-200/90 transition-all hover:shadow-2xl">
                
                {/* Form Header */}
                <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-teal-600 to-emerald-500 text-white flex items-center justify-center font-bold text-lg shadow-md shadow-teal-500/20">
                      🩺
                    </div>
                    <div>
                      <h2 className="font-extrabold text-slate-900 text-lg font-rajdhani tracking-wide">
                        {t('healthInsights.symptomAssessment') || 'Symptom Assessment'}
                      </h2>
                      <p className="text-xs text-slate-500 font-medium">
                        {t('healthInsights.configureParams') || 'Configure clinical parameters for your evaluation'}
                      </p>
                    </div>
                  </div>
                  
                  {selectedSymptoms.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAllSymptoms}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded-lg transition border border-rose-200/80"
                    >
                      {t('healthInsights.resetAll') || 'Reset All'}
                    </button>
                  )}
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                  
                  {/* Symptoms Input Field & Chips */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        {t('healthInsights.reportedSymptoms') || 'Reported Symptoms'} <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[11px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                        {selectedSymptoms.length} Selected
                      </span>
                    </div>

                    <div className="flex gap-2 mb-2.5">
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
                          🔍
                        </span>
                        <input
                          type="text"
                          value={symptomInput}
                          onChange={(e) => setSymptomInput(e.target.value)}
                          onKeyDown={handleKeyDown}
                          placeholder={t('healthInsights.typePlaceholder') || "Type symptom (e.g., headache, acne)..."}
                          className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 bg-slate-50/50 hover:bg-white transition"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => symptomInput.trim() && handleAddSymptom(symptomInput)}
                        className="px-4 py-2.5 bg-slate-900 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition shadow-sm active:scale-95"
                      >
                        + Add
                      </button>
                    </div>

                    {/* Active Selected Symptom Badges */}
                    <div className="min-h-[50px] p-2.5 bg-slate-50/90 rounded-2xl border border-dashed border-slate-300 flex flex-wrap gap-1.5 mb-3.5">
                      {selectedSymptoms.length === 0 ? (
                        <span className="text-xs text-slate-400 italic flex items-center px-2 py-1">
                          No symptoms chosen yet. Type above or tap suggestions below.
                        </span>
                      ) : (
                        selectedSymptoms.map((sym) => (
                          <span
                            key={sym}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-gradient-to-r from-teal-50 to-emerald-50 text-teal-900 border border-teal-200/90 text-xs font-semibold shadow-2xs hover:shadow-xs transition"
                          >
                            <span>•</span>
                            <span>{sym}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSymptom(sym)}
                              className="w-4 h-4 rounded-full bg-teal-200/70 hover:bg-rose-200 text-teal-800 hover:text-rose-800 flex items-center justify-center text-xs transition ml-1"
                              aria-label={`Remove ${sym}`}
                            >
                              &times;
                            </button>
                          </span>
                        ))
                      )}
                    </div>

                    {/* Suggested Token Categories */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                          {t('healthInsights.quickSuggestions') || 'Quick Suggestions:'}
                        </span>
                      </div>

                      {/* Category Tabs */}
                      <div className="flex flex-wrap gap-1 mb-2.5 pb-1">
                        {Object.keys(SYMPTOM_CATEGORIES).map((cat) => (
                          <button
                            type="button"
                            key={cat}
                            onClick={() => setActiveCategory(cat)}
                            className={`text-[11px] px-2.5 py-1 rounded-lg font-bold transition ${
                              activeCategory === cat
                                ? 'bg-teal-700 text-white shadow-2xs'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>

                      {/* Token Chips */}
                      <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                        {displayedTokens.map((sym) => {
                          const isSelected = selectedSymptoms.includes(sym.toLowerCase());
                          return (
                            <button
                              type="button"
                              key={sym}
                              onClick={() => (isSelected ? handleRemoveSymptom(sym) : handleAddSymptom(sym))}
                              className={`text-[11px] px-2.5 py-1 rounded-full border transition font-medium flex items-center gap-1 ${
                                isSelected
                                  ? 'bg-teal-600 text-white border-teal-600 shadow-2xs font-semibold'
                                  : 'bg-white text-slate-600 border-slate-200 hover:border-teal-400 hover:text-teal-700 hover:bg-teal-50/30'
                              }`}
                            >
                              <span>{isSelected ? '✓' : '+'}</span>
                              <span>{sym}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Patient Profile: Age Group */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                      {t('healthInsights.ageProfile') || 'Age Profile'}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {AGE_OPTIONS.map((opt) => (
                        <button
                          type="button"
                          key={opt.id}
                          onClick={() => setAgeGroup(opt.id)}
                          className={`p-2.5 rounded-xl border text-left transition relative flex flex-col justify-between ${
                            ageGroup === opt.id
                              ? 'border-teal-600 bg-teal-50/80 ring-2 ring-teal-500/20 shadow-xs'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-0.5">
                            <span className="text-xs font-bold text-slate-900 flex items-center gap-1">
                              <span>{opt.icon}</span> {opt.label.split(' ')[0]} {opt.label.split(' ')[1]}
                            </span>
                            {ageGroup === opt.id && (
                              <span className="w-2 h-2 rounded-full bg-teal-600" />
                            )}
                          </div>
                          <span className="text-[10px] text-slate-500 leading-tight">
                            {opt.label.split('(')[1]?.replace(')', '') || opt.desc}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Condition Duration & Severity in 2 columns */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Duration */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                        Duration
                      </label>
                      <div className="space-y-1.5">
                        {DURATION_OPTIONS.map((opt) => (
                          <button
                            type="button"
                            key={opt.id}
                            onClick={() => setConditionType(opt.id)}
                            className={`w-full px-3 py-2 rounded-xl border text-left text-xs font-medium transition flex items-center justify-between ${
                              conditionType === opt.id
                                ? 'border-teal-600 bg-teal-50 text-teal-900 font-bold ring-1 ring-teal-500/30'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              <span>{opt.icon}</span> {opt.label}
                            </span>
                            {conditionType === opt.id && <span>✓</span>}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Severity */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                        {t('healthInsights.severity') || 'Severity Level'}
                      </label>
                      <div className="space-y-1.5">
                        {SEVERITY_OPTIONS.map((opt) => (
                          <button
                            type="button"
                            key={opt.id}
                            onClick={() => setSeverity(opt.id)}
                            className={`w-full px-3 py-2 rounded-xl border text-left text-xs transition flex items-center justify-between ${
                              severity === opt.id
                                ? `${opt.badgeColor} font-bold ring-2 ring-slate-400/20 shadow-2xs`
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full ${opt.dotColor}`} />
                              <span>{opt.label}</span>
                            </span>
                            {severity === opt.id && <span>✓</span>}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Error Notification */}
                  {error && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <span className="text-rose-600 text-sm mt-0.5">⚠️</span>
                        <span>{error}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setError(null)}
                        className="text-rose-500 hover:text-rose-800 font-bold"
                      >
                        &times;
                      </button>
                    </div>
                  )}

                  {/* Submit Action Button */}
                  <button
                    type="submit"
                    disabled={isLoading || selectedSymptoms.length === 0}
                    className={`w-full py-3.5 px-6 rounded-2xl text-white font-extrabold text-sm tracking-wide shadow-lg transition-all flex items-center justify-center gap-2.5 ${
                      isLoading || selectedSymptoms.length === 0
                        ? 'bg-slate-300 cursor-not-allowed shadow-none text-slate-500'
                        : 'bg-gradient-to-r from-teal-700 via-emerald-600 to-teal-800 hover:from-teal-800 hover:to-emerald-700 hover:shadow-teal-600/30 active:scale-[0.99]'
                    }`}
                  >
                    {isLoading ? (
                      <>
                        <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"></path>
                        </svg>
                        <span>{t('healthInsights.synthesizing') || 'Synthesizing Health Assessment...'}</span>
                      </>
                    ) : (
                      <>
                        <span className="text-base">✨</span>
                        <span>{t('healthInsights.generateInsights') || 'Generate Health Insights & Care Plan'}</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Bottom Assurance Note */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="flex items-center gap-1 font-medium">
                    🛡️ Dual Clinical &amp; Herbal Assessment
                  </span>
                  <span className="font-semibold text-teal-700">
                    Always Free &amp; Instant
                  </span>
                </div>
              </div>
            </div>

            {/* ========================================================================= */}
            {/* RIGHT COLUMN: ASSESSMENT RESULTS & DUAL CLINICAL PROTOCOL                  */}
            {/* ========================================================================= */}
            <div id="prediction-results-view" className="lg:col-span-7 space-y-6">

              <section className="bg-white/95 backdrop-blur-xl rounded-3xl p-5 border border-slate-200/90 shadow-lg" aria-labelledby="insight-history-title">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <History className="w-5 h-5 text-teal-700" />
                    <div>
                      <h2 id="insight-history-title" className="font-bold text-slate-900">My Health Insights</h2>
                      <p className="text-xs text-slate-500">Your latest 50 saved assessments</p>
                    </div>
                  </div>
                  {canViewHistory && (
                    <button type="button" onClick={refreshHistory} disabled={historyLoading} className="text-xs font-semibold text-teal-700 hover:text-teal-900 disabled:opacity-50">
                      {historyLoading ? 'Refreshing…' : 'Refresh'}
                    </button>
                  )}
                </div>

                {!canViewHistory ? (
                  <p className="text-sm text-slate-600 rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <Link to="/login" className="font-semibold text-teal-700 hover:underline">Sign in</Link> with your AyuCare account to save and review personal history. Guest assessments are not saved.
                  </p>
                ) : historyLoading && historyItems.length === 0 ? (
                  <p className="inline-flex items-center gap-2 text-sm text-slate-500"><Loader2 className="w-4 h-4 animate-spin" />Loading saved insights…</p>
                ) : historyItems.length === 0 ? (
                  <p className="text-sm text-slate-500">No saved assessments yet. Your next signed-in assessment will appear here.</p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {historyItems.map((item) => (
                      <div key={item._id} className={`flex items-center gap-2 p-3 rounded-xl border ${selectedHistoryId === item._id ? 'border-teal-400 bg-teal-50/70' : 'border-slate-200 bg-slate-50/70'}`}>
                        <button type="button" onClick={() => handleSelectHistory(item)} className="min-w-0 flex-1 text-left">
                          <span className="block text-sm font-bold text-slate-800 truncate">{item.prediction?.predicted_condition || 'Health assessment'}</span>
                          <span className="block text-xs text-slate-600 truncate">{(item.symptoms || []).join(', ')}</span>
                          <span className="block text-[11px] text-slate-500 mt-1">{new Date(item.createdAt).toLocaleString()}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHistory(item._id)}
                          disabled={deletingHistoryId === item._id}
                          aria-label="Delete saved health insight"
                          title="Delete saved insight"
                          className="shrink-0 p-2 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                        >
                          {deletingHistoryId === item._id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {historyError && <p role="alert" className="mt-3 text-xs text-rose-700">{historyError}</p>}
              </section>
              
              {/* STATE A: AWAITING INPUT (Interactive Preview Cards) */}
              {!prediction && !isLoading && (
                <div className="bg-white/95 backdrop-blur-xl rounded-3xl p-8 sm:p-10 border border-slate-200/90 shadow-xl flex flex-col items-center justify-center min-h-[560px] text-center">
                  <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-teal-50 to-emerald-100 border border-teal-200/80 flex items-center justify-center text-4xl mb-5 text-teal-700 shadow-inner">
                    🌿
                  </div>
                  
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-2 font-rajdhani">
                    {t('healthInsights.awaitingParams') || 'Awaiting Your Health Parameters'}
                  </h3>
                  
                  <p className="text-sm text-slate-600 max-w-md mx-auto mb-8 leading-relaxed">
                    Select your symptoms on the left and tap <strong>&ldquo;Generate Health Insights&rdquo;</strong> to produce two comprehensive, structured care reports simultaneously.
                  </p>

                  {/* 4 Feature Preview Cards Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-xl w-full mb-8 text-left">
                    <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-emerald-50/30 border border-emerald-200/80 shadow-2xs hover:shadow-xs transition">
                      <div className="font-extrabold text-xs flex items-center gap-2 mb-1.5 text-emerald-900 font-rajdhani uppercase tracking-wider">
                        <span className="text-base">⚡</span> Daily Do&rsquo;s &amp; Don&rsquo;ts (Pathya/Apathya)
                      </div>
                      <p className="text-xs text-emerald-800 leading-relaxed">
                        Curated action plan of habits to adopt and critical triggers to avoid for rapid recovery.
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-50/80 to-teal-50/30 border border-teal-200/80 shadow-2xs hover:shadow-xs transition">
                      <div className="font-extrabold text-xs flex items-center gap-2 mb-1.5 text-teal-900 font-rajdhani uppercase tracking-wider">
                        <span className="text-base">🌿</span> Classical Ayurvedic Medicine
                      </div>
                      <p className="text-xs text-teal-800 leading-relaxed">
                        Authentic classical formulations (Churna, Vati, Kwatha), herbs, dietary rules &amp; yoga.
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-sky-50/30 border border-sky-200/80 shadow-2xs hover:shadow-xs transition">
                      <div className="font-extrabold text-xs flex items-center gap-2 mb-1.5 text-sky-900 font-rajdhani uppercase tracking-wider">
                        <span className="text-base">💊</span> Modern Clinical Medicine
                      </div>
                      <p className="text-xs text-sky-800 leading-relaxed">
                        Generic drug suggestions, pharmacological classes, therapeutic purpose &amp; OTC guidance.
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-gradient-to-br from-purple-50/80 to-purple-50/30 border border-purple-200/80 shadow-2xs hover:shadow-xs transition">
                      <div className="font-extrabold text-xs flex items-center gap-2 mb-1.5 text-purple-900 font-rajdhani uppercase tracking-wider">
                        <span className="text-base">🛍️</span> Skincare Product Recommendations
                      </div>
                      <p className="text-xs text-purple-800 leading-relaxed">
                        Active ingredient products (serums, creams, cleansers) with OTC vs Rx and usage tips.
                      </p>
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-3 text-xs text-slate-400 border-t border-slate-100 pt-5">
                    <span>⚡ Instant Multi-Domain Assessment</span>
                    <span>&bull;</span>
                    <span>🔒 Private &amp; Secure</span>
                    <span>&bull;</span>
                    <span>🛡️ Triage Warnings</span>
                  </div>
                </div>
              )}

              {/* STATE B: LOADING STATE */}
              {isLoading && (
                <div className="bg-white/95 backdrop-blur-xl rounded-3xl p-12 text-center border border-slate-200/90 shadow-xl flex flex-col items-center justify-center min-h-[560px]">
                  <div className="relative w-24 h-24 mb-6">
                    <div className="absolute inset-0 rounded-full border-4 border-teal-100 animate-ping opacity-60"></div>
                    <div className="relative w-24 h-24 rounded-full border-4 border-t-teal-700 border-r-emerald-500 border-b-transparent border-l-transparent animate-spin flex items-center justify-center">
                      <span className="text-3xl">🌿</span>
                    </div>
                  </div>
                  <h3 className="text-xl font-black text-slate-900 mb-2 font-rajdhani">
                    Evaluating Clinical &amp; Constitutional Factors...
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed mb-6">
                    Synthesizing symptom patterns into personalized Ayurvedic classical formulations, lifestyle Dinacharya, evidence-based modern therapeutics, and targeted product care.
                  </p>
                  
                  <div className="flex flex-col gap-2 text-xs text-slate-600 text-left max-w-xs w-full bg-slate-50 p-4 rounded-2xl border border-slate-200">
                    <div className="flex items-center gap-2 text-teal-800 font-semibold">
                      <span className="w-2 h-2 rounded-full bg-teal-600 animate-pulse" />
                      Mapping Dosha Imbalance (Samprapti)...
                    </div>
                    <div className="flex items-center gap-2 text-emerald-800 font-semibold">
                      <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                      Curating Classical &amp; Modern Pharmacopoeia...
                    </div>
                    <div className="flex items-center gap-2 text-sky-800 font-semibold">
                      <span className="w-2 h-2 rounded-full bg-sky-600 animate-pulse" />
                      Structuring Pathya &amp; Apathya Protocols...
                    </div>
                  </div>
                </div>
              )}

              {/* STATE C: PREDICTION READY */}
              {prediction && !isLoading && (
                <div className="space-y-6">

                  {/* 1. PRIMARY ASSESSMENT HEADER HERO CARD */}
                  <div className="bg-white/95 backdrop-blur-xl rounded-3xl p-6 sm:p-7 shadow-xl border border-slate-200/90 overflow-hidden relative">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-teal-100/50 via-emerald-100/30 to-transparent rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none" />

                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 pb-5 border-b border-slate-100">
                      <div>
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-800 border border-slate-200">
                            {prediction.category || 'Health Evaluation'}
                          </span>
                          <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ring-1 ${getDoshaBadgeColor(prediction.dosha_association)}`}>
                            Dosha: {prediction.dosha_association}
                          </span>
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200">
                            Dual Care Plan
                          </span>
                        </div>
                        
                        <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-900 font-rajdhani tracking-tight">
                          {prediction.predicted_condition}
                        </h2>
                      </div>

                      {/* Circular Match Gauge */}
                      <div className="flex items-center gap-3 bg-gradient-to-br from-teal-50 via-emerald-50 to-slate-50 border border-teal-200/90 rounded-2xl p-3 px-4 shadow-sm shrink-0">
                        <div className="relative w-14 h-14 flex items-center justify-center">
                          <svg className="w-14 h-14 transform -rotate-90" viewBox="0 0 36 36">
                            <path
                              className="text-teal-100"
                              strokeWidth="3.5"
                              stroke="currentColor"
                              fill="none"
                              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                            />
                            <path
                              className="text-teal-600 transition-all duration-1000 ease-out"
                              strokeDasharray={`${Math.min(prediction.confidence_score || 85, 100)}, 100`}
                              strokeWidth="3.5"
                              strokeLinecap="round"
                              stroke="currentColor"
                              fill="none"
                              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                            />
                          </svg>
                          <div className="absolute inset-0 flex items-center justify-center">
                            <span className="text-xs font-black text-teal-900">
                              {prediction.confidence_score}%
                            </span>
                          </div>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-teal-800 block">
                            Confidence
                          </span>
                          <span className="text-xs font-extrabold text-slate-800">
                            Assessment Match
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed my-4 font-normal">
                      {prediction.description}
                    </p>

                    {/* Matched Token Factors */}
                    {prediction.contributing_factors?.length > 0 && (
                      <div className="pt-3 border-t border-slate-100 flex items-center flex-wrap gap-1.5 text-xs">
                        <span className="font-bold text-slate-500 mr-1">Identified Factors:</span>
                        {prediction.contributing_factors.map((factor) => (
                          <span
                            key={factor}
                            className="px-2.5 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200/70 font-semibold text-[11px]"
                          >
                            ✓ {factor}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-4 border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCopySummary}
                          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-teal-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition active:scale-95"
                        >
                          <span>{copied ? '✓ Copied to Clipboard!' : '📋 Copy Care Plan'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition flex items-center gap-1"
                        >
                          <span>🖨️</span> {t('healthInsights.print') || 'Print'}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="text-xs font-bold text-teal-700 hover:text-teal-900 flex items-center gap-1"
                      >
                        ↑ {t('healthInsights.modifyParams') || 'Modify Parameters'}
                      </button>
                    </div>
                  </div>

                  {/* 2. SECTION NAVIGATION FILTER TABS */}
                  <div className="bg-white/90 backdrop-blur-md rounded-2xl p-1.5 shadow-md border border-slate-200/80 flex flex-wrap gap-1 sticky top-20 z-20">
                    <button
                      type="button"
                      onClick={() => setActiveTab('all')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                        activeTab === 'all'
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span>📑</span> {t('healthInsights.allSections') || 'All Sections'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('dos_donts')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                        activeTab === 'dos_donts'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-emerald-800 hover:bg-emerald-50'
                      }`}
                    >
                      <span>⚡</span> Do&rsquo;s &amp; Don&rsquo;ts
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('ayurveda')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                        activeTab === 'ayurveda'
                          ? 'bg-teal-700 text-white shadow-xs'
                          : 'text-teal-800 hover:bg-teal-50'
                      }`}
                    >
                      <span>🌿</span> Ayurvedic Care
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('modern')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                        activeTab === 'modern'
                          ? 'bg-sky-700 text-white shadow-xs'
                          : 'text-sky-800 hover:bg-sky-50'
                      }`}
                    >
                      <span>💊</span> Modern Medicine
                    </button>

                    {prediction.product_recommendations?.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('products')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                          activeTab === 'products'
                            ? 'bg-purple-700 text-white shadow-xs'
                            : 'text-purple-800 hover:bg-purple-50'
                        }`}
                      >
                        <span>🛍️</span> Recommended Products
                        <span className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveTab('safety')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                        activeTab === 'safety'
                          ? 'bg-rose-700 text-white shadow-xs'
                          : 'text-rose-800 hover:bg-rose-50'
                      }`}
                    >
                      <span>🚨</span> Safety &amp; Triage
                    </button>
                  </div>

                  {/* ========================================================================= */}
                  {/* SECTION: WHAT TO DO (DO'S) & WHAT NOT TO DO (DON'TS)                     */}
                  {/* ========================================================================= */}
                  {(activeTab === 'all' || activeTab === 'dos_donts') && (
                    <div className="bg-white/95 backdrop-blur-xl rounded-3xl p-6 sm:p-7 shadow-xl border border-slate-200/90 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-800 flex items-center justify-center font-bold text-lg">
                            ⚡
                          </div>
                          <div>
                            <h3 className="text-lg font-black text-slate-900 font-rajdhani tracking-tight">
                              {t('healthInsights.dosAndDonts') || 'Essential Action Plan: Do\'s & Don\'ts'}
                            </h3>
                            <p className="text-xs text-slate-500">
                              Pathya (Nourishing practices) &bull; Apathya (Detrimental habits to avoid)
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-amber-900 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
                          Critical Daily Regimen
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
                        
                        {/* What To Do (Do's) */}
                        <div className="rounded-2xl border-2 border-emerald-300 bg-gradient-to-b from-emerald-50/80 via-emerald-50/40 to-white p-5 flex flex-col justify-between shadow-xs">
                          <div>
                            <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-emerald-200/80">
                              <div className="flex items-center gap-2">
                                <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black text-sm shadow-xs">
                                  ✓
                                </span>
                                <div>
                                  <h4 className="font-extrabold text-sm text-emerald-950 uppercase tracking-wide font-rajdhani">
                                    {t('healthInsights.dosTitle') || 'What You SHOULD Do (Do\'s)'}
                                  </h4>
                                  <span className="text-[10px] text-emerald-700 font-medium">Pathya &bull; Nourishing Habits</span>
                                </div>
                              </div>
                              <span className="text-[10px] font-bold bg-emerald-200 text-emerald-900 px-2.5 py-0.5 rounded-full">
                                {prediction.what_to_do?.length || 0} Actions
                              </span>
                            </div>

                            <ul className="space-y-2.5">
                              {prediction.what_to_do && prediction.what_to_do.length > 0 ? (
                                prediction.what_to_do.map((item, idx) => (
                                  <li key={idx} className="flex items-start gap-2.5 text-xs text-emerald-950 leading-relaxed font-medium">
                                    <span className="w-5 h-5 rounded-full bg-emerald-200/90 text-emerald-800 flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5 shadow-2xs">
                                      {idx + 1}
                                    </span>
                                    <span>{item}</span>
                                  </li>
                                ))
                              ) : (
                                <li className="text-xs text-emerald-800 italic">
                                  Prioritize rest, warm hydration, and standard wholesome meals.
                                </li>
                              )}
                            </ul>
                          </div>

                          <div className="mt-4 pt-3 border-t border-emerald-200/70 text-[11px] text-emerald-800 flex items-center gap-1.5 font-semibold">
                            <span>💡 Core Takeaway:</span>
                            <span>Consistent daily routines (Dinacharya) restore metabolic and dosha harmony.</span>
                          </div>
                        </div>

                        {/* What NOT To Do (Don'ts) */}
                        <div className="rounded-2xl border-2 border-rose-300 bg-gradient-to-b from-rose-50/80 via-rose-50/40 to-white p-5 flex flex-col justify-between shadow-xs">
                          <div>
                            <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-rose-200/80">
                              <div className="flex items-center gap-2">
                                <span className="w-7 h-7 rounded-lg bg-rose-600 text-white flex items-center justify-center font-black text-sm shadow-xs">
                                  ✕
                                </span>
                                <div>
                                  <h4 className="font-extrabold text-sm text-rose-950 uppercase tracking-wide font-rajdhani">
                                    {t('healthInsights.dontsTitle') || 'What You Should NOT Do (Don\'ts)'}
                                  </h4>
                                  <span className="text-[10px] text-rose-700 font-medium">Apathya &bull; Critical Triggers to Avoid</span>
                                </div>
                              </div>
                              <span className="text-[10px] font-bold bg-rose-200 text-rose-900 px-2.5 py-0.5 rounded-full">
                                {prediction.what_not_to_do?.length || 0} Warnings
                              </span>
                            </div>

                            <ul className="space-y-2.5">
                              {prediction.what_not_to_do && prediction.what_not_to_do.length > 0 ? (
                                prediction.what_not_to_do.map((item, idx) => (
                                  <li key={idx} className="flex items-start gap-2.5 text-xs text-rose-950 leading-relaxed font-medium">
                                    <span className="w-5 h-5 rounded-full bg-rose-200/90 text-rose-800 flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5 shadow-2xs">
                                      ✕
                                    </span>
                                    <span>{item}</span>
                                  </li>
                                ))
                              ) : (
                                <li className="text-xs text-rose-800 italic">
                                  Avoid cold drinks, heavy fried foods, and unguided self-medication.
                                </li>
                              )}
                            </ul>
                          </div>

                          <div className="mt-4 pt-3 border-t border-rose-200/70 text-[11px] text-rose-800 flex items-center gap-1.5 font-semibold">
                            <span>⚠️ Critical Caution:</span>
                            <span>Ignoring dietary triggers and habit errors can exacerbate inflammation and prolong symptoms.</span>
                          </div>
                        </div>

                      </div>
                    </div>
                  )}

                  {/* ========================================================================= */}
                  {/* OUTPUT 1: AYURVEDIC REMEDIES & CLASSICAL FORMULATIONS                     */}
                  {/* ========================================================================= */}
                  {(activeTab === 'all' || activeTab === 'ayurveda') && (
                    <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-xl border-2 border-emerald-300/90 overflow-hidden">
                      {/* Header */}
                      <div className="bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center text-xl shadow-inner backdrop-blur-md">
                            🌿
                          </div>
                          <div>
                            <span className="text-[10px] uppercase font-bold tracking-widest text-emerald-200 block">
                              OUTPUT 1 OF 2 &bull; CLASSICAL AYURVEDA
                            </span>
                            <h3 className="text-lg sm:text-xl font-black tracking-tight font-rajdhani">
                              {t('healthInsights.ayurvedicCare') || 'Ayurvedic Remedies & Formulations'}
                            </h3>
                          </div>
                        </div>
                        <span className="text-xs font-bold bg-emerald-950/60 text-emerald-100 px-3.5 py-1.5 rounded-full border border-emerald-500/40 shadow-inner">
                          Constitutional Focus: {prediction.dosha_association}
                        </span>
                      </div>

                      <div className="p-6 sm:p-7 space-y-6">
                        
                        {/* Root Cause & Dosha Perspective */}
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900 mb-2 flex items-center gap-1.5">
                            <span>🌱</span> Root Cause &amp; Dosha Imbalance (Samprapti)
                          </h4>
                          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs sm:text-sm text-emerald-950 leading-relaxed font-medium shadow-2xs">
                            {prediction.ayurvedic_insights?.perspective || 'Traditionally associated with constitutional dosha disturbance.'}
                          </div>
                        </div>

                        {/* Classical Formulations (Aushadha) */}
                        <div className="p-5 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/60 to-white space-y-3 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <h5 className="font-extrabold text-xs uppercase tracking-wider text-emerald-950 flex items-center gap-1.5 font-rajdhani">
                              <span>📜</span> Suggested Classical Medicines &amp; Formulations (Aushadha)
                            </h5>
                            <span className="text-[10px] font-bold bg-emerald-200/90 text-emerald-900 px-2.5 py-0.5 rounded-full">
                              Classical Pharmacopoeia
                            </span>
                          </div>

                          <div className="p-3.5 rounded-xl bg-white border border-emerald-200/80 shadow-2xs">
                            <p className="text-xs sm:text-sm font-bold text-emerald-950 leading-relaxed">
                              {prediction.ayurvedic_insights?.formulations || 'Classical compound formulations advised under physician supervision.'}
                            </p>
                          </div>
                        </div>

                        {/* Herbs & Botanical Extracts */}
                        <div className="p-5 rounded-2xl border border-teal-200 bg-teal-50/40 space-y-3">
                          <h5 className="font-extrabold text-xs uppercase tracking-wider text-teal-950 flex items-center gap-1.5 font-rajdhani">
                            <span>🌿</span> Key Therapeutic Herbs &amp; Botanicals (Dravyaguna)
                          </h5>
                          
                          <div className="flex flex-wrap gap-2">
                            {prediction.ayurvedic_insights?.herbs?.split(',').map((herb) => (
                              <span
                                key={herb}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-teal-300 text-teal-950 text-xs font-bold shadow-2xs"
                              >
                                <span>🌱</span>
                                {herb.trim()}
                              </span>
                            )) || (
                              <span className="text-xs text-slate-700">
                                {prediction.ayurvedic_insights?.herbs}
                              </span>
                            )}
                          </div>

                          {prediction.ayurvedic_insights?.herb_purpose && (
                            <p className="text-xs text-teal-900 font-medium bg-white/80 p-3 rounded-xl border border-teal-100">
                              <strong>Therapeutic Action:</strong> {prediction.ayurvedic_insights.herb_purpose}
                            </p>
                          )}
                        </div>

                        {/* Dietary Regimen (Pathya Ahara) */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50">
                            <h5 className="font-bold text-xs uppercase tracking-wider text-emerald-900 mb-1.5 flex items-center gap-1.5">
                              <span>🥗</span> Foods to Favor (Pathya Ahara)
                            </h5>
                            <p className="text-xs text-emerald-950 leading-relaxed font-medium">
                              {prediction.ayurvedic_insights?.foods_to_consider ||
                               prediction.ayurvedic_insights?.diet_recommendation ||
                               'Warm, light, easily digestible freshly cooked food.'}
                            </p>
                          </div>

                          <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/50">
                            <h5 className="font-bold text-xs uppercase tracking-wider text-amber-900 mb-1.5 flex items-center gap-1.5">
                              <span>🚫</span> Foods to Limit or Avoid
                            </h5>
                            <p className="text-xs text-amber-950 leading-relaxed font-medium">
                              {prediction.ayurvedic_insights?.foods_to_limit ||
                               'Excessively oily, spicy, refrigerated, sour, and heavy processed foods.'}
                            </p>
                          </div>
                        </div>

                        {/* Home Remedies */}
                        {prediction.ayurvedic_insights?.home_remedies && (
                          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/80">
                            <h5 className="font-bold text-xs uppercase tracking-wider text-slate-800 mb-1.5 flex items-center gap-1.5">
                              <span>🍯</span> Kitchen &amp; Home Therapies (Upachara)
                            </h5>
                            <p className="text-xs text-slate-700 leading-relaxed font-medium">
                              {prediction.ayurvedic_insights.home_remedies}
                            </p>
                          </div>
                        )}

                        {/* Yoga, Lifestyle & Dinacharya */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          <div className="p-4 rounded-2xl border border-teal-200 bg-teal-50/40">
                            <h5 className="font-bold uppercase tracking-wider text-teal-900 mb-1.5 flex items-center gap-1.5">
                              <span>🧘</span> Yoga &amp; Pranayama
                            </h5>
                            <p className="text-teal-950 leading-relaxed font-medium">
                              {prediction.ayurvedic_insights?.yoga_pranayama || 'Gentle stretching, Nadi Shodhana pranayama, and mindful breathing.'}
                            </p>
                          </div>

                          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70">
                            <h5 className="font-bold uppercase tracking-wider text-slate-800 mb-1.5 flex items-center gap-1.5">
                              <span>🌅</span> Daily Lifestyle &amp; Sleep (Dinacharya)
                            </h5>
                            <p className="text-slate-700 leading-relaxed font-medium">
                              {prediction.ayurvedic_insights?.lifestyle || 'Maintain consistent sleep timing and balanced circadian rhythms.'}
                              {prediction.ayurvedic_insights?.sleep && ` • Sleep: ${prediction.ayurvedic_insights.sleep}`}
                            </p>
                          </div>
                        </div>

                      </div>
                    </div>
                  )}

                  {/* ========================================================================= */}
                  {/* OUTPUT 2: MODERN MEDICINES & CLINICAL PROTOCOL                            */}
                  {/* ========================================================================= */}
                  {(activeTab === 'all' || activeTab === 'modern') && (
                    <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-xl border-2 border-sky-300/90 overflow-hidden">
                      {/* Header */}
                      <div className="bg-gradient-to-r from-sky-800 via-blue-800 to-indigo-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center text-xl shadow-inner backdrop-blur-md">
                            💊
                          </div>
                          <div>
                            <span className="text-[10px] uppercase font-bold tracking-widest text-sky-200 block">
                              OUTPUT 2 OF 2 &bull; EVIDENCE-BASED MEDICINE
                            </span>
                            <h3 className="text-lg sm:text-xl font-black tracking-tight font-rajdhani">
                              {t('healthInsights.modernMedicine') || 'Modern Medicines & Clinical Care'}
                            </h3>
                          </div>
                        </div>
                        <span className="text-xs font-bold bg-sky-950/60 text-sky-100 px-3.5 py-1.5 rounded-full border border-sky-500/40 shadow-inner">
                          Evidence-Based Care
                        </span>
                      </div>

                      <div className="p-6 sm:p-7 space-y-6">
                        
                        {/* Modern Medicines Suggestion Section */}
                        <div className="p-5 rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50/70 to-white space-y-3.5 shadow-2xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h5 className="font-extrabold text-xs uppercase tracking-wider text-sky-950 flex items-center gap-1.5 font-rajdhani">
                              <span>💊</span> Suggested Generic Medicines &amp; Active Drugs
                            </h5>
                            <span className={`text-[10px] font-bold px-3 py-1 rounded-full border ${
                              prediction.modern_medical_insights?.prescription_required
                                ? 'bg-rose-100 text-rose-800 border-rose-300'
                                : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            }`}>
                              {prediction.modern_medical_insights?.prescription_required
                                ? '🔒 Prescription Required (Rx)'
                                : '🟢 Available Over-The-Counter (OTC) / Supportive'}
                            </span>
                          </div>

                          {/* Medicine Badges */}
                          <div className="flex flex-wrap gap-2 pt-1">
                            {prediction.modern_medical_insights?.suggested_medicines?.split(';').map((med) => (
                              <span
                                key={med}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-sky-300 text-sky-950 text-xs font-extrabold shadow-2xs"
                              >
                                <span className="text-sky-600">💊</span>
                                {med.trim()}
                              </span>
                            )) || (
                              <span className="text-xs text-slate-700">
                                {prediction.modern_medical_insights?.suggested_medicines || 'Clinical supportive care under physician advice.'}
                              </span>
                            )}
                          </div>

                          {/* Pharmacological Class & Purpose */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-xs">
                            <div className="p-3 rounded-xl bg-white border border-sky-100 shadow-2xs">
                              <span className="font-bold text-sky-900 block mb-0.5">Pharmacological Class:</span>
                              <span className="text-slate-700 font-semibold">
                                {prediction.modern_medical_insights?.medicine_class || 'Symptomatic supportive therapy'}
                              </span>
                            </div>
                            <div className="p-3 rounded-xl bg-white border border-sky-100 shadow-2xs">
                              <span className="font-bold text-sky-900 block mb-0.5">Therapeutic Purpose:</span>
                              <span className="text-slate-700 font-semibold">
                                {prediction.modern_medical_insights?.medicine_purpose || 'Symptom relief & management'}
                              </span>
                            </div>
                          </div>

                          {/* Precautions & Side Effects */}
                          {(prediction.modern_medical_insights?.common_side_effects || prediction.modern_medical_insights?.precautions) && (
                            <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 leading-relaxed font-medium">
                              <strong className="font-bold text-amber-900">Safety Precautions &amp; Side Effects: </strong>
                              {prediction.modern_medical_insights.common_side_effects}
                              {prediction.modern_medical_insights.precautions && ` • ${prediction.modern_medical_insights.precautions}`}
                            </div>
                          )}
                        </div>

                        {/* Clinical Overview & Medical Context */}
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-sky-900 mb-2 flex items-center gap-1.5">
                            <span>🔬</span> Clinical Overview &amp; Medical Context
                          </h4>
                          <div className="p-4 rounded-2xl bg-sky-50/50 border border-sky-200/80 text-xs sm:text-sm text-sky-950 leading-relaxed font-medium shadow-2xs">
                            {prediction.modern_medical_insights?.medical_context || 'Standard supportive outpatient care and lifestyle modification advised.'}
                          </div>
                        </div>

                        {/* Supportive Care & Diagnostic Investigations */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70">
                            <h5 className="font-bold text-xs uppercase tracking-wider text-slate-800 mb-1.5 flex items-center gap-1.5">
                              <span>💧</span> Supportive Care &amp; Home Management
                            </h5>
                            <p className="text-xs text-slate-700 leading-relaxed font-medium">
                              {prediction.modern_medical_insights?.supportive_care || 'Adequate hydration, scheduled rest, balanced nutrition, and symptom tracking.'}
                            </p>
                          </div>

                          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70">
                            <h5 className="font-bold text-xs uppercase tracking-wider text-slate-800 mb-1.5 flex items-center gap-1.5">
                              <span>📋</span> Diagnostic Tests to Consider
                            </h5>
                            <p className="text-xs text-slate-700 leading-relaxed font-medium">
                              {prediction.modern_medical_insights?.diagnostic_tests || 'Routine clinical assessment by primary care physician.'}
                            </p>
                          </div>
                        </div>

                      </div>
                    </div>
                  )}

                  {/* ========================================================================= */}
                  {/* PRODUCT RECOMMENDATIONS: SKINCARE & TARGETED FORMULATIONS                 */}
                  {/* ========================================================================= */}
                  {prediction.product_recommendations && prediction.product_recommendations.length > 0 &&
                    (activeTab === 'all' || activeTab === 'products') && (
                    <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-xl border-2 border-purple-300/90 overflow-hidden">
                      <div className="bg-gradient-to-r from-purple-800 via-violet-800 to-indigo-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center text-xl shadow-inner backdrop-blur-md">
                            🛍️
                          </div>
                          <div>
                            <span className="text-[10px] uppercase font-bold tracking-widest text-purple-200 block">
                              TARGETED PRODUCT GUIDE &bull; DERMATOLOGICAL CARE
                            </span>
                            <h3 className="text-lg sm:text-xl font-black tracking-tight font-rajdhani">
                              {t('healthInsights.recommendedProducts') || 'Recommended Products to Use'}
                            </h3>
                          </div>
                        </div>
                        <span className="text-xs font-bold bg-purple-950/60 text-purple-100 px-3.5 py-1.5 rounded-full border border-purple-400/40">
                          {prediction.product_recommendations.length} Selected Formulas
                        </span>
                      </div>

                      <div className="p-6 sm:p-7 space-y-4">
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Based on your reported skin symptoms, these curated active-ingredient formulations help target inflammation, repair the barrier, and accelerate healing:
                        </p>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {prediction.product_recommendations.map((prod, idx) => (
                            <div
                              key={idx}
                              className="p-4 rounded-2xl border border-purple-200 bg-gradient-to-br from-purple-50/60 via-violet-50/30 to-white hover:border-purple-400 hover:shadow-md transition flex flex-col justify-between gap-3 shadow-2xs"
                            >
                              <div>
                                <div className="flex items-start justify-between gap-2 mb-2">
                                  <div className="flex items-start gap-2.5">
                                    <span className="text-2xl mt-0.5">{prod.emoji || '🧴'}</span>
                                    <div>
                                      <h5 className="font-extrabold text-sm text-slate-900 leading-snug font-rajdhani">
                                        {prod.name}
                                      </h5>
                                      <span className="inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-200">
                                        {prod.type}
                                      </span>
                                    </div>
                                  </div>
                                  <span className={`shrink-0 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                                    prod.otc
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                      : 'bg-rose-100 text-rose-800 border-rose-300'
                                  }`}>
                                    {prod.otc ? '🟢 OTC' : '🔒 Rx Only'}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5 text-xs mb-2">
                                  <span className="font-bold text-slate-500 shrink-0">Key Active:</span>
                                  <span className="font-bold text-purple-900 bg-purple-100/70 px-2 py-0.5 rounded-lg border border-purple-200">
                                    {prod.key_ingredient}
                                  </span>
                                </div>

                                <p className="text-xs text-slate-700 font-medium leading-relaxed">
                                  ✅ {prod.benefit}
                                </p>
                              </div>

                              <div className="pt-2.5 border-t border-purple-100 text-xs text-purple-950 font-medium flex items-start gap-1.5 leading-relaxed bg-purple-50/50 p-2.5 rounded-xl">
                                <span className="shrink-0 text-purple-600">💡</span>
                                <span><strong>Usage Tip:</strong> {prod.usage_tip}</span>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 font-medium flex items-start gap-2">
                          <span className="shrink-0 text-base">⚠️</span>
                          <span><strong>Dermatological Safety Notice:</strong> These are therapeutic category recommendations based on active ingredients, not commercial brand endorsements. Always perform a patch-test 24 hours prior to full facial use and consult a dermatologist for personalized skincare regimens.</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ========================================================================= */}
                  {/* SAFETY, EMERGENCY TRIAGE & RED FLAGS                                      */}
                  {/* ========================================================================= */}
                  {(activeTab === 'all' || activeTab === 'safety') && (
                    <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-xl border-2 border-rose-300/90 overflow-hidden">
                      <div className="bg-gradient-to-r from-rose-800 via-red-800 to-rose-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center text-xl shadow-inner backdrop-blur-md">
                            🚨
                          </div>
                          <div>
                            <span className="text-[10px] uppercase font-bold tracking-widest text-rose-200 block">
                              CLINICAL SAFETY &bull; EMERGENCY TRIAGE
                            </span>
                            <h3 className="text-lg sm:text-xl font-black tracking-tight font-rajdhani">
                              {t('healthInsights.safetyTriage') || 'Red Flag Symptoms & Warning Signs'}
                            </h3>
                          </div>
                        </div>
                        <span className={`text-xs font-bold px-3 py-1 rounded-full border ${
                          prediction.safety_and_triage?.professional_care_required
                            ? 'bg-rose-950/80 text-rose-200 border-rose-400'
                            : 'bg-emerald-950/80 text-emerald-200 border-emerald-400'
                        }`}>
                          {prediction.safety_and_triage?.professional_care_required
                            ? '⚠️ Doctor Consultation Advised'
                            : '✅ Supportive Home Care'}
                        </span>
                      </div>

                      <div className="p-6 sm:p-7 space-y-4">
                        <div className="p-4 rounded-2xl bg-rose-50/80 border border-rose-200 text-xs text-rose-950 space-y-2">
                          <div className="font-extrabold text-sm text-rose-900 flex items-center gap-1.5 font-rajdhani">
                            <span>🚨</span> Warning Symptoms to Watch For:
                          </div>
                          <p className="font-bold text-xs leading-relaxed text-rose-950">
                            {prediction.safety_and_triage?.red_flag_symptoms || 'Severe unexplained pain, high fever, sudden shortness of breath, dizziness, or persistent vomiting.'}
                          </p>
                        </div>

                        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                          <strong className="text-slate-900 block mb-1">When to Seek Emergency / Immediate Care:</strong>
                          <p className="leading-relaxed">
                            {prediction.safety_and_triage?.when_to_seek_medical_help || 'Seek immediate medical attention if symptoms worsen rapidly, if fever fails to subside, or if breathing difficulty develops.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                </div>
              )}

            </div>
          </div>

          {/* Mandatory Health Disclaimer */}
          <div className="mt-12 max-w-4xl mx-auto p-5 bg-amber-50/80 border border-amber-200/90 rounded-2xl text-center text-xs text-amber-900/90 leading-relaxed shadow-sm">
            <strong className="font-bold text-amber-950">⚠️ Medical &amp; Educational Disclaimer: </strong>
            AyuCare Health Insights is designed strictly for educational exploration and personal wellness guidance.
            It does not formulate formal clinical diagnoses, prescriptions, or emergency treatments. Always consult a qualified
            physician, certified Ayurvedic practitioner, or primary healthcare provider regarding any health condition or prior to
            starting any pharmaceutical, herbal, or skincare regimen.
          </div>

        </div>
      </div>
    </div>
  );
}
