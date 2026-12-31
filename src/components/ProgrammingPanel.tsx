import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Code2,
  Download,
  GitBranch,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Terminal,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type {
  AutomationRule,
  RuleAction,
  RuleActionTarget,
  RuleOperator,
  RuleSensorKey,
} from '../rules/ruleEngine';
import type { ConnectionState, ConsoleEntry } from '../serial/types';

export type ProgramTabId = 'rules' | 'code';

interface ProgrammingPanelProps {
  activeTab: ProgramTabId;
  onChangeTab: (tab: ProgramTabId) => void;
  connectionState: ConnectionState;
  rules: AutomationRule[];
  onChangeRules: (next: AutomationRule[]) => void;
  onResetPresetRules: () => void;
  code: string;
  detached: boolean;
  onChangeCode: (next: string) => void;
  onToggleDetached: (detached: boolean) => void;
  onRunSnippet: () => void;
  onUploadMain: () => void;
  onAdaptScriptWithAi: () => void;
  isAiBusy: boolean;
  hasByokKey: boolean;
  consoleEntries: ConsoleEntry[];
  onClearConsole: () => void;
  onSendRepl: (line: string) => void;
}

export const ProgrammingPanel: React.FC<ProgrammingPanelProps> = ({
  activeTab,
  onChangeTab,
  connectionState,
  rules,
  onChangeRules,
  onResetPresetRules,
  code,
  detached,
  onChangeCode,
  onToggleDetached,
  onRunSnippet,
  onUploadMain,
  onAdaptScriptWithAi,
  isAiBusy,
  hasByokKey,
  consoleEntries,
  onClearConsole,
  onSendRepl,
}) => {
  const { t } = useI18n();
  const [replInput, setReplInput] = useState('');
  const consoleEndRef = useRef<HTMLDivElement | null>(null);
  const isActive = connectionState === 'connected' || connectionState === 'simulated';

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [consoleEntries]);

  const addRule = () => {
    const next: AutomationRule = {
      id: `rule-${Date.now().toString(36)}`,
      enabled: true,
      sensor: 'ultrasonic_cm',
      operator: '<',
      threshold: '15',
      thenAction: { target: 'M1', value: '60' },
      elseAction: { target: 'M1', value: '0' },
    };
    onChangeRules([...rules, next]);
  };

  const updateRule = (id: string, patch: Partial<AutomationRule>) => {
    onChangeRules(rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const updateRuleSensor = (id: string, sensor: RuleSensorKey) => {
    const defaults: Record<RuleSensorKey, { operator: RuleOperator; threshold: string }> = {
      ultrasonic_cm: { operator: '<', threshold: '20' },
      color: { operator: '==', threshold: 'blue' },
      reflectance: { operator: '==', threshold: 'black' },
      btn1: { operator: '==', threshold: 'pressed' },
      btn2: { operator: '==', threshold: 'pressed' },
    };
    updateRule(id, { sensor, ...defaults[sensor] });
  };

  const updateAction = (
    id: string,
    field: 'thenAction' | 'elseAction',
    target: RuleActionTarget,
    currentVal: string
  ) => {
    const defaultVal: Record<RuleActionTarget, string> = {
      M1: '60',
      M2: '60',
      S4: '150',
      S1: '90',
      NEOPIXEL: 'blue',
      BUZZER: '1760',
      NONE: '',
    };
    const nextAction: RuleAction = {
      target,
      value: field === 'elseAction' && (target === 'M1' || target === 'M2') ? '0' : defaultVal[target] || currentVal,
    };
    updateRule(id, { [field]: nextAction });
  };

  const moveRule = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= rules.length) return;
    const copy = [...rules];
    const [item] = copy.splice(index, 1);
    if (!item) return;
    copy.splice(target, 0, item);
    onChangeRules(copy);
  };

  const deleteRule = (id: string) => {
    onChangeRules(rules.filter((r) => r.id !== id));
  };

  const handleDownloadPy = () => {
    const blob = new Blob([code], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'main.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReplSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replInput.trim() || !isActive) return;
    onSendRepl(replInput.trim());
    setReplInput('');
  };

  const renderInlineAction = (
    rule: AutomationRule,
    field: 'thenAction' | 'elseAction',
    keyword: string,
    muted = false
  ) => {
    const act = rule[field];
    return (
      <span className="flex-row" style={{ gap: 4 }}>
        <span className={`rule-keyword ${muted ? 'rule-keyword-muted' : ''}`}>{keyword}</span>
        <select
          className="select-quiet"
          value={act.target}
          onChange={(e) =>
            updateAction(rule.id, field, e.target.value as RuleActionTarget, act.value)
          }
        >
          {field === 'elseAction' && <option value="NONE">{t.programming.noneAction}</option>}
          <option value="M1">{t.programming.ruleActionM1}</option>
          <option value="M2">{t.programming.ruleActionM2}</option>
          <option value="S4">{t.programming.ruleActionS4}</option>
          <option value="S1">{t.programming.ruleActionS1}</option>
          <option value="NEOPIXEL">{t.programming.ruleActionNeoPixel}</option>
          <option value="BUZZER">{t.programming.ruleActionBuzzer}</option>
        </select>

        {act.target === 'NEOPIXEL' && (
          <select
            className="select-quiet"
            value={act.value}
            onChange={(e) => updateRule(rule.id, { [field]: { ...act, value: e.target.value } })}
          >
            <option value="blue">{t.programming.colorBlue}</option>
            <option value="red">{t.programming.colorRed}</option>
            <option value="green">{t.programming.colorGreen}</option>
            <option value="off">{t.programming.colorOff}</option>
          </select>
        )}

        {(act.target === 'M1' || act.target === 'M2' || act.target === 'S1' || act.target === 'S4' || act.target === 'BUZZER') && (
          <input
            className="input-quiet mono"
            type="number"
            style={{ width: 58 }}
            value={act.value}
            onChange={(e) => updateRule(rule.id, { [field]: { ...act, value: e.target.value } })}
          />
        )}
      </span>
    );
  };

  return (
    <section className="pane">
      <div className="pane-header">
        <div className="pane-tabs" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === 'rules'}
            className={`pane-tab ${activeTab === 'rules' ? 'active' : ''}`}
            onClick={() => onChangeTab('rules')}
          >
            <GitBranch size={13} />
            <span>{t.programming.tabRules}</span>
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'code'}
            className={`pane-tab ${activeTab === 'code' ? 'active' : ''}`}
            onClick={() => onChangeTab('code')}
          >
            <Code2 size={13} />
            <span>{t.programming.tabCode}</span>
          </button>
        </div>

        <span className={`status-tag ${detached ? 'unverified' : 'info'}`}>
          <span className="status-tag-dot" />
          <span>{detached ? t.programming.syncStatusDetached : t.programming.syncStatusSynced}</span>
        </span>
      </div>

      <div className="pane-body">
        {activeTab === 'rules' && (
          <div>
            <div className="section-bar">
              <div className="flex-row" style={{ gap: 6 }}>
                <button className="btn btn-sm btn-primary" onClick={addRule}>
                  <Plus size={12} />
                  <span>{t.programming.addRule}</span>
                </button>
                <button className="btn btn-sm btn-ghost" onClick={onResetPresetRules}>
                  <RefreshCw size={11} />
                  <span>{t.programming.resetPresetRules}</span>
                </button>
              </div>
              <button className="btn btn-sm" disabled={!isActive} onClick={onUploadMain}>
                <Upload size={11} />
                <span>{t.programming.uploadMain}</span>
              </button>
            </div>

            {rules.map((rule, idx) => (
              <div key={rule.id} className={`rule-strip ${rule.enabled ? '' : 'disabled'}`}>
                {/* Line 1: Condition + Compact Row Actions */}
                <div className="flex-between">
                  <div className="rule-strip-line">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) => updateRule(rule.id, { enabled: e.target.checked })}
                      aria-label={`Rule ${idx + 1}`}
                    />
                    <span className="rule-keyword">{t.programming.ifLabel}</span>
                    <select
                      className="select-quiet"
                      value={rule.sensor}
                      onChange={(e) => updateRuleSensor(rule.id, e.target.value as RuleSensorKey)}
                    >
                      <option value="ultrasonic_cm">{t.programming.ruleSensorUltrasonic}</option>
                      <option value="color">{t.programming.ruleSensorColor}</option>
                      <option value="reflectance">{t.programming.ruleSensorReflect}</option>
                      <option value="btn1">{t.programming.ruleSensorBtn1}</option>
                      <option value="btn2">{t.programming.ruleSensorBtn2}</option>
                    </select>

                    {rule.sensor === 'ultrasonic_cm' ? (
                      <>
                        <select
                          className="select-quiet mono"
                          value={rule.operator}
                          onChange={(e) =>
                            updateRule(rule.id, { operator: e.target.value as RuleOperator })
                          }
                        >
                          <option value="<">&lt;</option>
                          <option value=">">&gt;</option>
                          <option value="==">==</option>
                        </select>
                        <input
                          className="input-quiet mono"
                          type="number"
                          style={{ width: 52 }}
                          value={rule.threshold}
                          onChange={(e) => updateRule(rule.id, { threshold: e.target.value })}
                        />
                        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          cm
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="mono" style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                          =
                        </span>
                        {rule.sensor === 'color' && (
                          <select
                            className="select-quiet"
                            value={rule.threshold}
                            onChange={(e) => updateRule(rule.id, { threshold: e.target.value })}
                          >
                            <option value="blue">{t.programming.colorBlue}</option>
                            <option value="red">{t.programming.colorRed}</option>
                            <option value="green">{t.programming.colorGreen}</option>
                          </select>
                        )}
                        {rule.sensor === 'reflectance' && (
                          <select
                            className="select-quiet"
                            value={rule.threshold}
                            onChange={(e) => updateRule(rule.id, { threshold: e.target.value })}
                          >
                            <option value="black">{t.programming.reflectBlack}</option>
                            <option value="white">{t.programming.reflectWhite}</option>
                          </select>
                        )}
                        {(rule.sensor === 'btn1' || rule.sensor === 'btn2') && (
                          <select
                            className="select-quiet"
                            value={rule.threshold}
                            onChange={(e) => updateRule(rule.id, { threshold: e.target.value })}
                          >
                            <option value="pressed">{t.programming.pressed}</option>
                            <option value="released">{t.programming.released}</option>
                          </select>
                        )}
                      </>
                    )}
                  </div>

                  <div className="flex-row" style={{ gap: 1 }}>
                    <button
                      className="btn btn-icon-sm btn-ghost"
                      disabled={idx === 0}
                      onClick={() => moveRule(idx, -1)}
                    >
                      <ArrowUp size={11} />
                    </button>
                    <button
                      className="btn btn-icon-sm btn-ghost"
                      disabled={idx === rules.length - 1}
                      onClick={() => moveRule(idx, 1)}
                    >
                      <ArrowDown size={11} />
                    </button>
                    <button className="btn btn-icon-sm btn-ghost" onClick={() => deleteRule(rule.id)}>
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>

                {/* Line 2: Compact THEN + ELSE inline strip */}
                <div className="rule-strip-line" style={{ paddingLeft: 20, gap: 10 }}>
                  {renderInlineAction(rule, 'thenAction', t.programming.thenLabel)}
                  <span style={{ color: 'var(--border-strong)' }}>|</span>
                  {renderInlineAction(rule, 'elseAction', t.programming.elseLabel, true)}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'code' && (
          <div className="code-editor-wrap">
            <div className="section-bar" style={{ flexWrap: 'wrap' }}>
              <div className="flex-row" style={{ gap: 4, flexWrap: 'wrap' }}>
                {detached ? (
                  <button className="btn btn-sm btn-ghost" onClick={() => onToggleDetached(false)}>
                    <Lock size={11} />
                    <span>{t.programming.resyncBtn}</span>
                  </button>
                ) : (
                  <button className="btn btn-sm btn-ghost" onClick={() => onToggleDetached(true)}>
                    <Unlock size={11} />
                    <span>{t.programming.detachBtn}</span>
                  </button>
                )}

                <button className="btn btn-sm btn-ghost" disabled={!isActive} onClick={onRunSnippet}>
                  <Play size={11} />
                  <span>{t.programming.runSnippet}</span>
                </button>

                <button className="btn btn-sm btn-primary" disabled={!isActive} onClick={onUploadMain}>
                  <Upload size={11} />
                  <span>{t.programming.uploadMain}</span>
                </button>

                <button className="btn btn-sm btn-ghost" onClick={handleDownloadPy}>
                  <Download size={11} />
                  <span>{t.programming.downloadPy}</span>
                </button>
              </div>

              <button
                className="btn btn-sm btn-ghost"
                disabled={isAiBusy || !hasByokKey}
                onClick={onAdaptScriptWithAi}
                title={t.programming.aiAdaptPorts}
              >
                <Sparkles size={11} />
                <span>{t.programming.aiAdaptPorts}</span>
              </button>
            </div>

            <textarea
              className="code-textarea"
              spellCheck={false}
              value={code}
              onChange={(e) => {
                if (!detached) onToggleDetached(true);
                onChangeCode(e.target.value);
              }}
            />
          </div>
        )}
      </div>

      {/* Serial REPL Console Dock */}
      <div className="console-pane">
        <div className="section-bar">
          <span className="section-title">
            <Terminal size={12} />
            <span>{t.programming.consoleTitle}</span>
          </span>
          <button className="btn btn-sm btn-ghost" onClick={onClearConsole}>
            {t.programming.consoleClear}
          </button>
        </div>

        <div className="console-log">
          {consoleEntries.map((entry) => (
            <div key={entry.id} className={`console-line ${entry.kind}`}>
              <span className="console-ts">{entry.ts}</span>
              <span>{entry.text}</span>
            </div>
          ))}
          <div ref={consoleEndRef} />
        </div>

        <form className="console-input-bar" onSubmit={handleReplSubmit}>
          <span className="mono" style={{ color: 'var(--accent-bright)', fontSize: 12 }}>
            &gt;&gt;&gt;
          </span>
          <input
            className="input-quiet mono"
            style={{ flex: 1 }}
            disabled={!isActive}
            value={replInput}
            onChange={(e) => setReplInput(e.target.value)}
            placeholder={t.programming.consolePlaceholder}
          />
          <button className="btn btn-sm btn-ghost" type="submit" disabled={!isActive || !replInput.trim()}>
            <Send size={11} />
            <span>{t.programming.send}</span>
          </button>
        </form>
      </div>
    </section>
  );
};
