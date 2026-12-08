import React from 'react';
import { Link } from 'react-router-dom';
import {
  Leaf,
  Sparkles,
  Utensils,
  CalendarCheck,
  Dumbbell,
  BookOpen,
  Compass,
  ShieldAlert,
  ArrowRight,
  Info,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import { useAuth } from '../context/AuthContext';

const WELLNESS_MODULES = [
  {
    title: 'Dosha Prakriti Quiz',
    description: 'Assess your Vata, Pitta, and Kapha constitutional balance.',
    path: '/dosha-quiz',
    icon: Leaf,
    tag: 'Constitution',
  },
  {
    title: 'Ayurvedic Insights',
    description: 'Explore traditional dosha-balancing herbs, routines, and seasonal habits.',
    path: '/ayurvedic-insights',
    icon: Sparkles,
    tag: 'Herbs & Routines',
  },
  {
    title: 'Symptom ML Health Insights',
    description: 'Preserved scikit-learn symptom classifier with integrative wellness guidance.',
    path: '/health-insights',
    icon: Compass,
    tag: 'ML Model',
  },
  {
    title: 'Food & Nutrition Analyzer',
    description: 'Analyze meals with estimated macros and Ayurvedic Ahara alignment.',
    path: '/wellness/food-analyzer',
    icon: Utensils,
    tag: 'Ahara',
  },
  {
    title: 'Personalized Wellness Plan',
    description: 'Generate structured daily Dinacharya, diet, and movement routines.',
    path: '/wellness/plan',
    icon: CalendarCheck,
    tag: 'Dinacharya',
  },
  {
    title: 'Fitness & Wellness Zone',
    description: 'Track daily water, sleep, activity minutes, and restorative yoga.',
    path: '/fitness-wellness',
    icon: Dumbbell,
    tag: 'Vitality',
  },
  {
    title: 'Knowledge Hub',
    description: 'Curated articles, recipes, and educational Ayurvedic guides.',
    path: '/knowledge-hub',
    icon: BookOpen,
    tag: 'Education',
  },
  {
    title: 'Health-Risk Assessment',
    description: 'Evaluate lifestyle habits and wellness risks with transparent scoring.',
    path: '/health-risk-assessment',
    icon: ShieldAlert,
    tag: 'Screening',
  },
];

const AyurvedicWellnessPage = () => {
  const { user } = useAuth();

  return (
    <AppShell
      title="Ayurvedic Wellness Hub"
      subtitle="Dedicated holistic wellness modules — kept separate from clinical lab interpretation"
    >
      <div className="bg-white rounded-2xl border border-emerald-200 p-5 mb-6 flex items-start gap-3">
        <Info className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-bold text-slate-900">
            Dedicated Traditional &amp; Lifestyle Wellness Section
          </p>
          <p className="text-xs text-slate-600 mt-1">
            All Ayurvedic guidance, Dosha profiling, nutrition plans, and symptom-based ML insights are preserved here separately from your modern clinical lab records and diagnostic metrics.
            {user?.bodyType && (
              <>
                {' '}
                Your saved Dosha profile: <strong className="text-emerald-700">{user.bodyType}</strong>.
              </>
            )}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {WELLNESS_MODULES.map((mod) => {
          const Icon = mod.icon;
          return (
            <Link
              key={mod.path}
              to={mod.path}
              className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-emerald-300 transition-colors group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                    {mod.tag}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-emerald-700">
                  {mod.title}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{mod.description}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 mt-4">
                Open Module <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          );
        })}
      </div>
    </AppShell>
  );
};

export default AyurvedicWellnessPage;
