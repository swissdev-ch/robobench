import React from 'react';
import { ArrowDown, ArrowUp, Plus, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { useI18n } from '../i18n';
import type {
  AutomationRule,
  RuleAction,
  RuleActionTarget,
  RuleOperator,
  RuleSensorKey,
} from '../rules/ruleEngine';

interface RulesDrawerProps {
  open: boolean;
  isActive: boolean;
  rules: AutomationRule[];
  onChangeRules: (next: AutomationRule[]) => void;
  onResetPresetRules: () => void;
  onUploadMain: () => void;
  onClose: () => void;
}

export const RulesDrawer: React.FC<RulesDrawerProps> = ({
  open,
  isActive,
  rules,
  onChangeRules,
  onResetPresetRules,
  onUploadMain,
  onClose,
}) => {
  const { t } = useI18n();
  if (!open) return null;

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

  const renderActionRow = (
    rule: AutomationRule,
    field: 'thenAction' | 'elseAction',
    keyword: string,
    muted = false
  ) => {
    const act = rule[field];
    return (
      <div className="rule-strip-line" style={{ paddingLeft: 18 }}>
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
            style={{ width: 54 }}
            value={act.value}
            onChange={(e) => updateRule(rule.id, { [field]: { ...act, value: e.target.value } })}
          />
        )}
      </div>
    );
  };

  return (
    <aside className="rules-drawer" aria-label={t.programming.tabRules}>
      <div className="rules-drawer-header">
        <span className="section-title">{t.programming.tabRules}</span>
        <div className="flex-row" style={{ gap: 4 }}>
          <button className="btn btn-icon-sm btn-ghost" onClick={addRule} title={t.programming.addRule}>
            <Plus size={13} />
          </button>
          <button
            className="btn btn-icon-sm btn-ghost"
            onClick={onResetPresetRules}
            title={t.programming.resetPresetRules}
          >
            <RefreshCw size={12} />
          </button>
          <button
            className="btn btn-icon-sm btn-ghost"
            disabled={!isActive}
            onClick={onUploadMain}
            title={t.programming.uploadMain}
          >
            <Upload size={12} />
          </button>
          <button className="btn btn-icon-sm btn-ghost" onClick={onClose} aria-label="Close">
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="rules-drawer-body">
        {rules.map((rule, idx) => (
          <div key={rule.id} className={`rule-strip ${rule.enabled ? '' : 'disabled'}`}>
            <div className="flex-between">
              <div className="rule-strip-line">
                <input
                  type="checkbox"
                  checked={rule.enabled}
                  onChange={(e) => updateRule(rule.id, { enabled: e.target.checked })}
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
              </div>

              <div className="flex-row" style={{ gap: 0 }}>
                <button
                  className="btn btn-icon-sm btn-ghost"
                  disabled={idx === 0}
                  onClick={() => moveRule(idx, -1)}
                >
                  <ArrowUp size={10} />
                </button>
                <button
                  className="btn btn-icon-sm btn-ghost"
                  disabled={idx === rules.length - 1}
                  onClick={() => moveRule(idx, 1)}
                >
                  <ArrowDown size={10} />
                </button>
                <button className="btn btn-icon-sm btn-ghost" onClick={() => deleteRule(rule.id)}>
                  <Trash2 size={10} />
                </button>
              </div>
            </div>

            <div className="rule-strip-line" style={{ paddingLeft: 18 }}>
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
                  <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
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

            {renderActionRow(rule, 'thenAction', t.programming.thenLabel)}
            {renderActionRow(rule, 'elseAction', t.programming.elseLabel, true)}
          </div>
        ))}
      </div>
    </aside>
  );
};
