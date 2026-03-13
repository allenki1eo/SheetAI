import React, { useState, useRef, useEffect } from "react";
import {
  Send,
  Bot,
  User,
  Loader2,
  X,
  RotateCcw,
  Globe,
  Search,
  Sparkles,
  Copy,
  ChevronDown,
  ChevronUp,
  Settings,
  MessageSquare,
  Zap,
} from "lucide-react";
import type { WorkbookInstance } from "@fortune-sheet/react";
import { useSpreadsheetStore } from "../store/useSpreadsheetStore";
import { aiApi } from "../services/api";
import { ModelSettings } from "./ModelSettings";
import type { ChatMessage, SpreadsheetOperation } from "../types";

const QUICK_PROMPTS = [
  { icon: "📊", label: "Analyze data", prompt: "Analyze the data in this spreadsheet and give me a summary of key statistics and insights." },
  { icon: "🔍", label: "Find duplicates", prompt: "Find and highlight duplicate values in the spreadsheet." },
  { icon: "📈", label: "Add totals", prompt: "Add SUM formulas at the bottom of each numeric column." },
  { icon: "🌐", label: "Search web", prompt: "Search the web for " },
  { icon: "🕷️", label: "Scrape URL", prompt: "Scrape data from this URL: " },
  { icon: "🔤", label: "Sort A-Z", prompt: "Sort the data alphabetically by the first column in ascending order." },
  { icon: "💰", label: "Format currency", prompt: "Format all numeric cells as currency with 2 decimal places." },
  { icon: "📅", label: "Format dates", prompt: "Format all date cells with the format mm/dd/yyyy." },
];

const PROVIDER_BADGE_COLORS: Record<string, string> = {
  anthropic: "bg-orange-400/30 text-orange-100",
  openrouter: "bg-purple-400/30 text-purple-100",
};

interface AIPanelProps {
  workbookRef: React.RefObject<WorkbookInstance | null>;
}

export const AIPanel: React.FC<AIPanelProps> = ({ workbookRef }) => {
  const {
    chatMessages, isLoading, sheets, activeSheet, apiHistory,
    addChatMessage, setApiHistory, setIsLoading, applyOperation,
    clearChat, isAIPanelOpen, toggleAIPanel,
    selectedProvider, selectedModel, anthropicKey, openrouterKey,
    sessionUsage, addMessageUsage,
  } = useSpreadsheetStore();

  const [input, setInput] = useState("");
  const [showQuickPrompts, setShowQuickPrompts] = useState(true);
  const [activeTab, setActiveTab] = useState<"chat" | "settings">("chat");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  const handleSend = async () => {
    const message = input.trim();
    if (!message || isLoading) return;

    setInput("");
    setShowQuickPrompts(false);
    setActiveTab("chat");

    const userMsg: ChatMessage = { role: "user", content: message, timestamp: Date.now() };
    addChatMessage(userMsg);
    setIsLoading(true);

    try {
      const result = await aiApi.chat(
        message, sheets, apiHistory, activeSheet,
        selectedProvider, selectedModel, anthropicKey, openrouterKey
      );

      if (result.operations?.length > 0) {
        result.operations.forEach((op: SpreadsheetOperation) => applyOperation(op));
        // Sync updated data to the fortune-sheet Workbook instance
        const updatedSheets = useSpreadsheetStore.getState().sheets;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        workbookRef.current?.updateSheet(updatedSheets as any[]);
      }

      const aiMsg: ChatMessage = {
        role: "assistant",
        content: result.response,
        timestamp: Date.now(),
        operations: result.operations,
        usage: result.usage,
      };
      addChatMessage(aiMsg);
      setApiHistory(result.updatedHistory);

      if (result.usage) addMessageUsage(result.usage);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { error?: string } }; message?: string };
      const errorMsg: ChatMessage = {
        role: "assistant",
        content: `Error: ${error?.response?.data?.error || error?.message || "Something went wrong. Check your API key in Settings."}`,
        timestamp: Date.now(),
      };
      addChatMessage(errorMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleQuickPrompt = (prompt: string) => {
    setInput(prompt);
    inputRef.current?.focus();
  };

  const copyToClipboard = (text: string) => navigator.clipboard.writeText(text);

  // Usage bar data
  const contextWindow = 200000; // rough default; ModelSettings shows per-model window
  const totalUsedTokens = sessionUsage.totalInputTokens + sessionUsage.totalOutputTokens;
  const usagePct = Math.min((totalUsedTokens / contextWindow) * 100, 100);
  const usageColor =
    usagePct > 80 ? "bg-red-500" : usagePct > 50 ? "bg-amber-500" : "bg-green-400";

  const modelLabel = selectedModel.includes("/")
    ? selectedModel.split("/")[1]
    : selectedModel.replace("claude-", "").replace("-20241022", "").replace("-20251001", "");

  if (!isAIPanelOpen) return null;

  return (
    <div className="ai-panel w-80 xl:w-96 flex-shrink-0 flex flex-col">
      {/* ── Header ── */}
      <div className="flex items-center justify-between px-3 py-2 bg-gradient-to-r from-green-600 to-emerald-600 text-white flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 flex-shrink-0" />
          <span className="font-semibold text-sm">AI Assistant</span>
          <span
            className={`text-xs px-1.5 py-0.5 rounded font-medium truncate max-w-[110px] ${PROVIDER_BADGE_COLORS[selectedProvider] || "bg-white/20 text-white/90"}`}
            title={selectedModel}
          >
            {modelLabel}
          </span>
        </div>
        <div className="flex items-center gap-0.5 flex-shrink-0">
          {/* Settings tab toggle */}
          <button
            className={`p-1 rounded transition-colors ${activeTab === "settings" ? "bg-white/30" : "hover:bg-white/20"}`}
            title="Model Settings & Usage"
            onClick={() => setActiveTab(activeTab === "settings" ? "chat" : "settings")}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
          <button
            className="p-1 hover:bg-white/20 rounded transition-colors"
            title="Clear chat"
            onClick={clearChat}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            className="p-1 hover:bg-white/20 rounded transition-colors"
            title="Close"
            onClick={toggleAIPanel}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ── Usage bar (always visible) ── */}
      <div className="px-3 py-1.5 bg-gray-900 flex items-center gap-2 flex-shrink-0">
        <Zap className="w-3 h-3 text-gray-400 flex-shrink-0" />
        <div className="flex-1 h-1.5 bg-gray-700 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${usageColor}`}
            style={{ width: `${Math.max(usagePct, usagePct > 0 ? 2 : 0)}%` }}
          />
        </div>
        <span className="text-[10px] font-mono text-gray-400 flex-shrink-0">
          {usagePct.toFixed(1)}%
        </span>
        {sessionUsage.totalCostUsd > 0 && (
          <span className="text-[10px] font-mono text-amber-400 flex-shrink-0">
            ${sessionUsage.totalCostUsd.toFixed(4)}
          </span>
        )}
      </div>

      {/* ── Tab bar ── */}
      <div className="flex border-b border-gray-200 bg-white flex-shrink-0">
        <TabBtn
          icon={<MessageSquare className="w-3.5 h-3.5" />}
          label="Chat"
          active={activeTab === "chat"}
          onClick={() => setActiveTab("chat")}
          badge={chatMessages.length > 0 ? String(chatMessages.length) : undefined}
        />
        <TabBtn
          icon={<Settings className="w-3.5 h-3.5" />}
          label="Model & Usage"
          active={activeTab === "settings"}
          onClick={() => setActiveTab("settings")}
        />
      </div>

      {/* ── Settings tab ── */}
      {activeTab === "settings" && (
        <div className="flex-1 overflow-y-auto min-h-0">
          <ModelSettings />
        </div>
      )}

      {/* ── Chat tab ── */}
      {activeTab === "chat" && (
        <>
          {/* Capabilities badges */}
          <div className="flex gap-1 flex-wrap px-3 py-2 bg-green-50 border-b border-gray-200 flex-shrink-0">
            {[
              { icon: <Globe className="w-3 h-3" />, label: "Web Scrape" },
              { icon: <Search className="w-3 h-3" />, label: "Web Search" },
              { icon: <Bot className="w-3 h-3" />, label: "Formula AI" },
              { icon: <Sparkles className="w-3 h-3" />, label: "Data Analysis" },
            ].map((cap) => (
              <div
                key={cap.label}
                className="flex items-center gap-1 text-xs bg-white border border-green-200 text-green-700 rounded-full px-2 py-0.5"
              >
                {cap.icon}
                {cap.label}
              </div>
            ))}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 min-h-0">
            {chatMessages.length === 0 ? (
              <div className="text-center py-6">
                <Bot className="w-12 h-12 text-green-400 mx-auto mb-3" />
                <h3 className="font-semibold text-gray-700 text-sm">How can I help?</h3>
                <p className="text-xs text-gray-500 mt-1">
                  Ask me to analyze data, fill formulas, scrape websites, search the web, or edit your spreadsheet.
                </p>
              </div>
            ) : (
              chatMessages.map((msg, i) => (
                <MessageBubble key={i} message={msg} onCopy={copyToClipboard} />
              ))
            )}

            {isLoading && (
              <div className="flex items-start gap-2">
                <div className="w-7 h-7 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
                  <Bot className="w-4 h-4 text-green-600" />
                </div>
                <div className="bg-gray-100 rounded-2xl rounded-tl-sm px-4 py-2">
                  <div className="flex gap-1 items-center h-5">
                    <div className="w-1.5 h-1.5 bg-gray-400 rounded-full typing-dot" />
                    <div className="w-1.5 h-1.5 bg-gray-400 rounded-full typing-dot" />
                    <div className="w-1.5 h-1.5 bg-gray-400 rounded-full typing-dot" />
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompts */}
          {showQuickPrompts && chatMessages.length === 0 && (
            <div className="px-3 py-2 border-t border-gray-100 flex-shrink-0">
              <button
                className="flex items-center gap-1 text-xs text-gray-500 mb-2"
                onClick={() => setShowQuickPrompts(!showQuickPrompts)}
              >
                <Sparkles className="w-3 h-3" />
                Quick actions
                {showQuickPrompts ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
              <div className="grid grid-cols-2 gap-1">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp.label}
                    onClick={() => handleQuickPrompt(qp.prompt)}
                    className="flex items-center gap-1.5 text-xs text-left px-2 py-1.5 bg-gray-50 hover:bg-gray-100 rounded border border-gray-200 transition-colors truncate"
                  >
                    <span>{qp.icon}</span>
                    <span className="truncate">{qp.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input */}
          <div className="px-3 py-3 border-t border-gray-200 bg-gray-50 flex-shrink-0">
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask AI to edit, analyze, search, scrape..."
                disabled={isLoading}
                rows={2}
                className="flex-1 resize-none text-sm px-3 py-2 border border-gray-300 rounded-xl outline-none focus:border-green-400 focus:ring-2 focus:ring-green-100 bg-white disabled:opacity-50 transition-all"
                style={{ minHeight: "60px", maxHeight: "120px" }}
              />
              <button
                onClick={handleSend}
                disabled={isLoading || !input.trim()}
                className="flex-shrink-0 w-9 h-9 bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white rounded-xl flex items-center justify-center transition-colors"
              >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-1.5">
              Enter to send · Shift+Enter for new line
            </p>
          </div>
        </>
      )}
    </div>
  );
};

// ── Tab button ────────────────────────────────────────────────────────────────
const TabBtn: React.FC<{
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
  badge?: string;
}> = ({ icon, label, active, onClick, badge }) => (
  <button
    onClick={onClick}
    className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium border-b-2 transition-colors ${
      active
        ? "border-green-500 text-green-700 bg-green-50"
        : "border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50"
    }`}
  >
    {icon}
    {label}
    {badge && (
      <span className="ml-0.5 bg-green-100 text-green-700 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
        {badge}
      </span>
    )}
  </button>
);

// ── Message bubble ────────────────────────────────────────────────────────────
const MessageBubble: React.FC<{
  message: ChatMessage;
  onCopy: (text: string) => void;
}> = ({ message, onCopy }) => {
  const isUser = message.role === "user";
  const [showOperations, setShowOperations] = useState(false);

  const renderContent = (content: string) => {
    const lines = content.split("\n");
    return lines.map((line, i) => {
      if (line.startsWith("**") && line.endsWith("**")) {
        return <p key={i} className="font-semibold">{line.slice(2, -2)}</p>;
      }
      if (line.startsWith("- ") || line.startsWith("• ")) {
        return <li key={i} className="ml-3 list-disc">{renderInline(line.slice(2))}</li>;
      }
      if (line.startsWith("# ")) return <h3 key={i} className="font-bold text-base mt-1">{line.slice(2)}</h3>;
      if (line.startsWith("## ")) return <h4 key={i} className="font-semibold mt-1">{line.slice(3)}</h4>;
      if (line === "") return <br key={i} />;
      return <p key={i}>{renderInline(line)}</p>;
    });
  };

  const renderInline = (text: string) => {
    const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/);
    return parts.map((part, i) => {
      if (part.startsWith("`") && part.endsWith("`")) {
        return <code key={i} className="bg-gray-200 text-gray-800 rounded px-1 text-xs font-mono">{part.slice(1, -1)}</code>;
      }
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={i}>{part.slice(2, -2)}</strong>;
      }
      return part;
    });
  };

  return (
    <div className={`flex items-start gap-2 message-animate ${isUser ? "flex-row-reverse" : ""}`}>
      <div
        className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
          isUser ? "bg-blue-500" : "bg-green-100"
        }`}
      >
        {isUser ? <User className="w-4 h-4 text-white" /> : <Bot className="w-4 h-4 text-green-600" />}
      </div>

      <div className={`max-w-[85%] ${isUser ? "items-end" : "items-start"} flex flex-col`}>
        <div
          className={`${
            isUser
              ? "bg-blue-600 text-white rounded-2xl rounded-tr-sm"
              : "bg-gray-100 text-gray-800 rounded-2xl rounded-tl-sm"
          } px-3 py-2 text-sm leading-relaxed`}
        >
          <div className={`prose prose-sm max-w-none ${isUser ? "text-white" : ""}`}>
            {renderContent(message.content)}
          </div>
        </div>

        {/* Operations badge */}
        {message.operations && message.operations.length > 0 && (
          <div className="mt-1">
            <button
              onClick={() => setShowOperations(!showOperations)}
              className="flex items-center gap-1 text-xs text-green-600 hover:text-green-700"
            >
              <Sparkles className="w-3 h-3" />
              {message.operations.length} operation{message.operations.length > 1 ? "s" : ""} applied
              {showOperations ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
            {showOperations && (
              <div className="mt-1 text-xs text-gray-600 bg-green-50 rounded p-2 space-y-0.5">
                {message.operations.map((op, i) => (
                  <div key={i} className="flex items-center gap-1">
                    <span className="text-green-500">✓</span>
                    <span className="font-mono">{op.operation}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Usage badge per message */}
        {message.usage && (
          <div className="mt-0.5 text-[10px] text-gray-400 font-mono">
            {message.usage.inputTokens.toLocaleString()} in · {message.usage.outputTokens.toLocaleString()} out
            {message.usage.estimatedCostUsd > 0 && ` · $${message.usage.estimatedCostUsd.toFixed(5)}`}
          </div>
        )}

        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-xs text-gray-400">
            {new Date(message.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
          <button
            onClick={() => onCopy(message.content)}
            className="p-0.5 hover:bg-gray-200 rounded"
            title="Copy"
          >
            <Copy className="w-3 h-3 text-gray-400" />
          </button>
        </div>
      </div>
    </div>
  );
};
