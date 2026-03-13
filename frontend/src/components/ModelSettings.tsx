import React, { useEffect, useState } from "react";
import {
  Key,
  ChevronDown,
  CheckCircle2,
  XCircle,
  RefreshCw,
  TrendingUp,
  Coins,
  MessageSquare,
  Zap,
} from "lucide-react";
import { useSpreadsheetStore } from "../store/useSpreadsheetStore";
import { aiApi } from "../services/api";
import type { ModelInfo, Provider } from "../types";

const PROVIDER_COLORS: Record<Provider, string> = {
  anthropic: "bg-orange-500",
  openrouter: "bg-purple-600",
};

export const ModelSettings: React.FC = () => {
  const {
    selectedProvider, selectedModel,
    anthropicKey, openrouterKey,
    sessionUsage, lastMessageUsage,
    setSelectedProvider, setSelectedModel,
    setAnthropicKey, setOpenrouterKey,
    resetSessionUsage,
  } = useSpreadsheetStore();

  const [models, setModels] = useState<Record<string, ModelInfo[]>>({});
  const [status, setStatus] = useState<{ anthropicConfigured: boolean; openrouterConfigured: boolean } | null>(null);
  const [showAnthropicKey, setShowAnthropicKey] = useState(false);
  const [showOpenrouterKey, setShowOpenrouterKey] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(false);

  useEffect(() => {
    fetchModels();
    fetchStatus();
  }, []);

  const fetchModels = async () => {
    try {
      const data = await aiApi.getModels();
      setModels(data);
    } catch { /* ignore */ }
  };

  const fetchStatus = async () => {
    setLoadingStatus(true);
    try {
      const data = await aiApi.getStatus();
      setStatus(data);
    } catch { /* ignore */ }
    finally { setLoadingStatus(false); }
  };

  const currentModels = models[selectedProvider] || [];
  const currentModel = currentModels.find((m) => m.id === selectedModel);
  const contextWindow = currentModel?.contextWindow || 200000;

  const estimatedContextTokens = sessionUsage.totalInputTokens + sessionUsage.totalOutputTokens;
  const contextUsagePct = Math.min((estimatedContextTokens / contextWindow) * 100, 100);

  const handleProviderChange = (provider: Provider) => {
    setSelectedProvider(provider);
    const firstModel = models[provider]?.[0];
    if (firstModel) setSelectedModel(firstModel.id);
  };

  const isProviderReady = (provider: Provider) => {
    if (provider === "anthropic") return !!(status?.anthropicConfigured || anthropicKey);
    if (provider === "openrouter") return !!(status?.openrouterConfigured || openrouterKey);
    return false;
  };

  return (
    <div className="flex flex-col gap-4 px-3 py-3">

      {/* Provider selection */}
      <Section title="AI Provider">
        <div className="grid grid-cols-2 gap-2">
          {(["anthropic", "openrouter"] as Provider[]).map((p) => (
            <button
              key={p}
              onClick={() => handleProviderChange(p)}
              className={`relative flex flex-col items-start gap-1 p-2.5 rounded-lg border-2 text-left transition-all ${
                selectedProvider === p
                  ? "border-green-500 bg-green-50"
                  : "border-gray-200 hover:border-gray-300 bg-white"
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className={`w-2 h-2 rounded-full ${PROVIDER_COLORS[p]}`} />
                {isProviderReady(p)
                  ? <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                  : <XCircle className="w-3.5 h-3.5 text-gray-300" />
                }
              </div>
              <span className="text-xs font-semibold text-gray-800 leading-tight">
                {p === "anthropic" ? "Anthropic" : "OpenRouter"}
              </span>
              <span className="text-[10px] text-gray-500">
                {p === "anthropic" ? "Claude models" : "100+ models"}
              </span>
            </button>
          ))}
        </div>
      </Section>

      {/* Model selector */}
      <Section title="Model">
        <div className="relative">
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="w-full appearance-none text-sm bg-white border border-gray-300 rounded-lg px-3 py-2 pr-8 outline-none focus:border-green-400 cursor-pointer"
          >
            {currentModels.length === 0 ? (
              <option value={selectedModel}>{selectedModel}</option>
            ) : (
              currentModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}{!m.supportsTools ? " ⚠️" : ""}
                </option>
              ))
            )}
          </select>
          <ChevronDown className="w-4 h-4 text-gray-400 absolute right-2.5 top-2.5 pointer-events-none" />
        </div>

        {currentModel && (
          <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
            <StatBox label="Context" value={formatTokens(currentModel.contextWindow)} />
            <StatBox label="In /1M" value={`$${currentModel.inputCost.toFixed(2)}`} />
            <StatBox label="Out /1M" value={`$${currentModel.outputCost.toFixed(2)}`} />
          </div>
        )}

        {currentModel && !currentModel.supportsTools && (
          <p className="mt-1.5 text-xs text-amber-600 bg-amber-50 rounded px-2 py-1">
            ⚠️ This model doesn't support tool calls — AI won't edit the spreadsheet directly.
          </p>
        )}
      </Section>

      {/* API Keys */}
      <Section title="API Keys">
        <div className="space-y-2">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                Anthropic
              </label>
              {status && (
                <span className={`text-[10px] font-medium ${status.anthropicConfigured ? "text-green-600" : "text-gray-400"}`}>
                  {status.anthropicConfigured ? "✓ env key" : "not in env"}
                </span>
              )}
            </div>
            <div className="flex gap-1">
              <input
                type={showAnthropicKey ? "text" : "password"}
                placeholder="sk-ant-... (optional override)"
                value={anthropicKey}
                onChange={(e) => setAnthropicKey(e.target.value)}
                className="flex-1 text-xs border border-gray-200 rounded px-2 py-1.5 outline-none focus:border-green-400 bg-gray-50"
              />
              <button
                className="px-2 py-1 text-xs border border-gray-200 rounded hover:bg-gray-100"
                onClick={() => setShowAnthropicKey((v) => !v)}
              >
                <Key className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-600" />
                OpenRouter
              </label>
              {status && (
                <span className={`text-[10px] font-medium ${status.openrouterConfigured ? "text-green-600" : "text-gray-400"}`}>
                  {status.openrouterConfigured ? "✓ env key" : "not in env"}
                </span>
              )}
            </div>
            <div className="flex gap-1">
              <input
                type={showOpenrouterKey ? "text" : "password"}
                placeholder="sk-or-... (optional override)"
                value={openrouterKey}
                onChange={(e) => setOpenrouterKey(e.target.value)}
                className="flex-1 text-xs border border-gray-200 rounded px-2 py-1.5 outline-none focus:border-green-400 bg-gray-50"
              />
              <button
                className="px-2 py-1 text-xs border border-gray-200 rounded hover:bg-gray-100"
                onClick={() => setShowOpenrouterKey((v) => !v)}
              >
                <Key className="w-3 h-3" />
              </button>
            </div>
          </div>

          <button
            className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-700"
            onClick={fetchStatus}
            disabled={loadingStatus}
          >
            <RefreshCw className={`w-3 h-3 ${loadingStatus ? "animate-spin" : ""}`} />
            Refresh key status
          </button>
        </div>
      </Section>

      {/* Usage Statistics */}
      <Section
        title="Session Usage"
        action={
          <button
            onClick={resetSessionUsage}
            className="text-[10px] text-gray-400 hover:text-red-500 flex items-center gap-0.5"
          >
            <RefreshCw className="w-2.5 h-2.5" /> Reset
          </button>
        }
      >
        <div className="space-y-3">
          {/* Context window usage bar */}
          <div>
            <div className="flex justify-between text-xs text-gray-500 mb-1">
              <span className="flex items-center gap-1"><Zap className="w-3 h-3" /> Context usage</span>
              <span className="font-mono font-medium">{contextUsagePct.toFixed(1)}%</span>
            </div>
            <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  contextUsagePct > 80 ? "bg-red-500" :
                  contextUsagePct > 50 ? "bg-amber-500" : "bg-green-500"
                }`}
                style={{ width: `${contextUsagePct}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-gray-400 mt-0.5">
              <span>{formatTokens(estimatedContextTokens)} used</span>
              <span>{formatTokens(contextWindow)} window</span>
            </div>
          </div>

          {/* Stats grid */}
          <div className="grid grid-cols-2 gap-2">
            <UsageStat
              icon={<TrendingUp className="w-3.5 h-3.5 text-blue-500" />}
              label="Input tokens"
              value={formatTokens(sessionUsage.totalInputTokens)}
            />
            <UsageStat
              icon={<TrendingUp className="w-3.5 h-3.5 text-green-500" />}
              label="Output tokens"
              value={formatTokens(sessionUsage.totalOutputTokens)}
            />
            <UsageStat
              icon={<MessageSquare className="w-3.5 h-3.5 text-purple-500" />}
              label="Messages"
              value={String(sessionUsage.messageCount)}
            />
            <UsageStat
              icon={<Coins className="w-3.5 h-3.5 text-amber-500" />}
              label="Est. cost"
              value={`$${sessionUsage.totalCostUsd.toFixed(4)}`}
            />
          </div>

          {/* Last message detail */}
          {lastMessageUsage && (
            <div className="bg-gray-50 rounded-lg p-2 text-xs text-gray-600 space-y-0.5">
              <p className="font-medium text-gray-700">Last message</p>
              <p>Model: <span className="font-mono">{lastMessageUsage.modelName}</span></p>
              <p>Tokens: <span className="font-mono">{lastMessageUsage.inputTokens.toLocaleString()} in / {lastMessageUsage.outputTokens.toLocaleString()} out</span></p>
              <p>Cost: <span className="font-mono">${lastMessageUsage.estimatedCostUsd.toFixed(5)}</span></p>
            </div>
          )}

          {sessionUsage.messageCount === 0 && (
            <p className="text-xs text-gray-400 text-center py-2">Send a message to see usage stats</p>
          )}
        </div>
      </Section>
    </div>
  );
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const Section: React.FC<{
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}> = ({ title, children, action }) => (
  <div>
    <div className="flex items-center justify-between mb-2">
      <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{title}</h3>
      {action}
    </div>
    {children}
  </div>
);

const StatBox: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="bg-gray-50 rounded px-1.5 py-1 text-center">
    <p className="text-[10px] text-gray-400">{label}</p>
    <p className="text-xs font-semibold text-gray-700 font-mono">{value}</p>
  </div>
);

const UsageStat: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
}> = ({ icon, label, value }) => (
  <div className="bg-gray-50 rounded-lg p-2 flex items-center gap-2">
    {icon}
    <div>
      <p className="text-[10px] text-gray-400">{label}</p>
      <p className="text-xs font-bold text-gray-700 font-mono">{value}</p>
    </div>
  </div>
);

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}
