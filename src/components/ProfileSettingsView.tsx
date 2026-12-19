import React, { useEffect, useState } from 'react';
import { Cpu, Save, Settings, Shield, User } from 'lucide-react';
import type {
  FontSizeOption,
  FreeAiModelId,
  PreferredTone,
  ThemeMode,
  TranscriptRetention,
  UserProfile,
} from '../types/teachmate';

interface ProfileProps {
  profile: UserProfile | null;
  onSaveProfile: (updates: Partial<UserProfile>) => Promise<void>;
}

export const TrainerProfileView: React.FC<ProfileProps> = ({ profile, onSaveProfile }) => {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [headline, setHeadline] = useState(profile?.headline || '');
  const [experienceSummary, setExperienceSummary] = useState(profile?.experienceSummary || '');
  const [preferredTone, setPreferredTone] = useState<PreferredTone>(
    profile?.preferredTone || 'conversational'
  );
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setHeadline(profile.headline || '');
      setExperienceSummary(profile.experienceSummary || '');
      setPreferredTone(profile.preferredTone || 'conversational');
    }
  }, [profile?.uid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveProfile({
      displayName: displayName.trim(),
      headline: headline.trim(),
      experienceSummary: experienceSummary.trim(),
      preferredTone,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <User className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          Trainer Profile
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Personalize Section A (Trainer Introductions) and speaking note style across your courses.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Display Name
          </label>
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Professional Headline
          </label>
          <input
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="e.g. Principal Cloud Architect & Technical Educator"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Relevant Experience Summary
          </label>
          <textarea
            rows={3}
            value={experienceSummary}
            onChange={(e) => setExperienceSummary(e.target.value)}
            placeholder="Used by AI to weave realistic war stories and trainer hooks into introductions..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Preferred Speaking Note Tone
          </label>
          <select
            value={preferredTone}
            onChange={(e) => setPreferredTone(e.target.value as PreferredTone)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="conversational">Conversational Mentor</option>
            <option value="hands-on">Hands-on Live Builder</option>
            <option value="structured">Structured Enterprise Trainer</option>
            <option value="academic">Academic Lecturer</option>
          </select>
        </div>
        <div className="flex items-center justify-between pt-2">
          {saved ? (
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Profile saved.
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <Save className="w-4 h-4" />
            Save Profile
          </button>
        </div>
      </form>
    </div>
  );
};

interface SettingsProps {
  profile: UserProfile | null;
  theme: ThemeMode;
  onChangeTheme: (t: ThemeMode) => void;
  onSaveSettings: (updates: Partial<UserProfile>) => Promise<void>;
}

const FREE_MODEL_CHOICES: Array<{
  id: FreeAiModelId;
  label: string;
  description: string;
}> = [
  {
    id: 'auto',
    label: 'Auto (Smart Free-Tier Rotation)',
    description: 'Uses Gemini Helium first and rotates automatically to alternate free models if rate limits hit.',
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium (gemini-helium)',
    description: 'Fast, balanced free-tier model with higher daily request capacity.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (gemini-3.5-flash-lite)',
    description: 'Lightweight, lowest-latency free-tier model for rapid responses and high availability.',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (gemini-4-hydrogen)',
    description: 'Deep reasoning free-tier model (20 requests/day limit on Free Tier).',
  },
];

export const SettingsView: React.FC<SettingsProps> = ({
  profile,
  theme,
  onChangeTheme,
  onSaveSettings,
}) => {
  const [liveDefaultDark, setLiveDefaultDark] = useState(profile?.liveDefaultDark ?? true);
  const [transcriptRetention, setTranscriptRetention] = useState<TranscriptRetention>(
    profile?.transcriptRetention || 'session_only'
  );
  const [fontSize, setFontSize] = useState<FontSizeOption>(profile?.fontSize || 'md');
  const [preferredModel, setPreferredModel] = useState<FreeAiModelId>(
    profile?.preferredModel || 'auto'
  );
  const [autoFallbackModel, setAutoFallbackModel] = useState<boolean>(
    profile?.autoFallbackModel ?? true
  );
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (profile) {
      setLiveDefaultDark(profile.liveDefaultDark ?? true);
      setTranscriptRetention(profile.transcriptRetention || 'session_only');
      setFontSize(profile.fontSize || 'md');
      setPreferredModel(profile.preferredModel || 'auto');
      setAutoFallbackModel(profile.autoFallbackModel ?? true);
    }
  }, [profile?.uid, profile?.preferredModel, profile?.autoFallbackModel]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      defaultTheme: theme,
      liveDefaultDark,
      transcriptRetention,
      fontSize,
      preferredModel,
      autoFallbackModel,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Settings className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          Workspace & Privacy Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Configure extended monitor defaults, typography scale, and audio transcript retention.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 text-sm"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-medium">Workspace Theme</p>
            <p className="text-xs text-slate-500">Switch between Light and Dark workspace modes.</p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['light', 'dark'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeTheme(m)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize ${
                  theme === m
                    ? 'bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div>
            <p className="font-medium">Default Live Teaching Mode to Dark Theme</p>
            <p className="text-xs text-slate-500">
              Recommended for low-glare reading on an extended monitor during live classes.
            </p>
          </div>
          <input
            type="checkbox"
            checked={liveDefaultDark}
            onChange={(e) => setLiveDefaultDark(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
        </div>

        <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div>
            <p className="font-medium">Default Reading Font Size</p>
            <p className="text-xs text-slate-500">Applies to Live Teaching Mode notes.</p>
          </div>
          <select
            value={fontSize}
            onChange={(e) => setFontSize(e.target.value as FontSizeOption)}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="sm">Small</option>
            <option value="md">Medium</option>
            <option value="lg">Large</option>
            <option value="xl">Extra Large</option>
          </select>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 font-medium">
            <Cpu className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>AI Model &amp; Free-Tier Rate-Limit Protection</span>
          </div>
          <p className="text-xs text-slate-500">
            Choose which free-tier Gemini model to prioritize across curriculum generation, copilot chat, troubleshooting, and slide creation.
          </p>
          <div className="grid gap-2">
            {FREE_MODEL_CHOICES.map((choice) => {
              const selected = preferredModel === choice.id;
              return (
                <label
                  key={choice.id}
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="preferredModel"
                    value={choice.id}
                    checked={selected}
                    onChange={() => setPreferredModel(choice.id)}
                    className="mt-0.5 text-indigo-600"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {choice.label}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {choice.description}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>

          <label className="flex items-center justify-between gap-4 pt-2 cursor-pointer">
            <div>
              <p className="text-xs font-medium text-slate-900 dark:text-white">
                Automatically switch to alternate free models on 429 rate limits
              </p>
              <p className="text-xs text-slate-500">
                If your selected model hits a daily or per-minute quota (429), TeachMate AI automatically retries with the next available free model.
              </p>
            </div>
            <input
              type="checkbox"
              checked={autoFallbackModel}
              onChange={(e) => setAutoFallbackModel(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 shrink-0"
            />
          </label>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2 font-medium">
            <Shield className="w-4 h-4 text-emerald-600" />
            <span>Audio & Transcript Retention Policy</span>
          </div>
          <p className="text-xs text-slate-500">
            Raw microphone audio is never retained by default. Choose how recognized text snippets are handled:
          </p>
          <select
            value={transcriptRetention}
            onChange={(e) => setTranscriptRetention(e.target.value as TranscriptRetention)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="none">Do not retain transcripts (in-memory only while listening)</option>
            <option value="session_only">Retain during active session only</option>
            <option value="save_to_history">Save key detected questions to course copilot history</option>
          </select>
        </div>

        <div className="flex items-center justify-between pt-2">
          {saved ? (
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Preferences saved.
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <Save className="w-4 h-4" />
            Save Preferences
          </button>
        </div>
      </form>
    </div>
  );
};
