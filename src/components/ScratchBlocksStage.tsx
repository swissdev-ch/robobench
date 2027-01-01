import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Loader2,
  Play,
  Plus,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  appendBlockToTree,
  createBlinkPresetBlocks,
  createDrivePresetBlocks,
  createScratchBlock,
  createWroPresetBlocks,
  moveBlockInTree,
  removeBlockFromTree,
  updateBlockInTree,
  type BlockColorChoice,
  type BlockCondition,
  type BlockConditionKind,
  type ContainerSlot,
  type ScratchBlock,
  type ScratchBlockType,
} from '../blocks/blockEngine';
import type { BoardRuntime } from '../boards/types';
import { useI18n } from '../i18n';

interface ScratchBlocksStageProps {
  runtime?: BoardRuntime;
  blocks: ScratchBlock[];
  onChangeBlocks: (next: ScratchBlock[]) => void;
  isActive: boolean;
  isRunningBlocks: boolean;
  isUploading: boolean;
  activeBlockId: string | null;
  onRunBlocks: () => void;
  onStopBlocks: () => void;
  onUploadMain: () => void;
  onOpenCodeTab?: () => void;
}

interface InsertTarget {
  parentId: string | null;
  slot: ContainerSlot;
  label: string;
}

export const ScratchBlocksStage: React.FC<ScratchBlocksStageProps> = ({
  runtime = 'micropython',
  blocks,
  onChangeBlocks,
  isActive,
  isRunningBlocks,
  isUploading,
  activeBlockId,
  onRunBlocks,
  onStopBlocks,
  onUploadMain,
  onOpenCodeTab,
}) => {
  const { locale, t } = useI18n();
  const isDe = locale === 'de';
  const isArduino = runtime === 'arduino';
  const [selectedPreset, setSelectedPreset] = useState<'wro' | 'blink' | 'drive'>('wro');
  const [target, setTarget] = useState<InsertTarget>({
    parentId: null,
    slot: 'children',
    label: t.blocks.hatTitle,
  });

  const applyPreset = (preset: 'wro' | 'blink' | 'drive') => {
    setSelectedPreset(preset);
    const next =
      preset === 'blink'
        ? createBlinkPresetBlocks()
        : preset === 'drive'
          ? createDrivePresetBlocks()
          : createWroPresetBlocks();
    onChangeBlocks(next);
    setTarget({ parentId: null, slot: 'children', label: t.blocks.hatTitle });
  };

  const snapBlock = (type: ScratchBlockType, withElse = false) => {
    const newBlk = createScratchBlock(type, withElse);
    onChangeBlocks(appendBlockToTree(blocks, target.parentId, target.slot, newBlk));
    if (newBlk.type === 'forever' || newBlk.type === 'repeat') {
      setTarget({
        parentId: newBlk.id,
        slot: 'children',
        label: newBlk.type === 'forever' ? t.blocks.lblForever : `${t.blocks.lblRepeat} ${newBlk.times}`,
      });
    } else if (newBlk.type === 'if_else') {
      setTarget({
        parentId: newBlk.id,
        slot: 'thenChildren',
        label: `${t.blocks.lblIf} → ${t.blocks.lblThen}`,
      });
    }
  };

  const renderConditionPill = (
    cond: BlockCondition,
    onChange: (next: BlockCondition) => void
  ) => {
    const changeKind = (kind: BlockConditionKind) => {
      const defaults: Record<BlockConditionKind, string> = {
        ultra_lt: '20',
        ultra_gt: '30',
        color_eq: 'blue',
        reflect_eq: 'black',
        btn_pressed: 'BTN1',
      };
      onChange({ kind, value: defaults[kind] });
    };

    return (
      <span className="scratch-cond-chip">
        <select
          className="scratch-inline-select"
          value={cond.kind}
          onChange={(e) => changeKind(e.target.value as BlockConditionKind)}
        >
          <option value="ultra_lt">{t.blocks.condUltraLt}</option>
          <option value="ultra_gt">{t.blocks.condUltraGt}</option>
          <option value="color_eq">{t.blocks.condColorEq}</option>
          <option value="reflect_eq">{t.blocks.condReflectEq}</option>
          <option value="btn_pressed">{t.blocks.condBtnPressed}</option>
        </select>

        {(cond.kind === 'ultra_lt' || cond.kind === 'ultra_gt') && (
          <>
            <input
              className="scratch-inline-input mono"
              type="number"
              style={{ width: 48 }}
              value={cond.value}
              onChange={(e) => onChange({ ...cond, value: e.target.value })}
            />
            <span className="mono" style={{ fontSize: 11, opacity: 0.78 }}>
              cm
            </span>
          </>
        )}

        {cond.kind === 'color_eq' && (
          <select
            className="scratch-inline-select"
            value={cond.value}
            onChange={(e) => onChange({ ...cond, value: e.target.value })}
          >
            <option value="blue">{t.programming.colorBlue}</option>
            <option value="red">{t.programming.colorRed}</option>
            <option value="green">{t.programming.colorGreen}</option>
          </select>
        )}

        {cond.kind === 'reflect_eq' && (
          <select
            className="scratch-inline-select"
            value={cond.value}
            onChange={(e) => onChange({ ...cond, value: e.target.value })}
          >
            <option value="black">{t.programming.reflectBlack}</option>
            <option value="white">{t.programming.reflectWhite}</option>
          </select>
        )}

        {cond.kind === 'btn_pressed' && (
          <select
            className="scratch-inline-select mono"
            value={cond.value}
            onChange={(e) => onChange({ ...cond, value: e.target.value })}
          >
            <option value="BTN1">BTN1</option>
            <option value="BTN2">BTN2</option>
          </select>
        )}
      </span>
    );
  };

  const renderBlockActions = (blk: ScratchBlock) => (
    <span className="scratch-block-actions">
      <button
        type="button"
        className="btn btn-icon-sm btn-ghost"
        title={isDe ? 'Nach oben' : 'Move up'}
        onClick={(e) => {
          e.stopPropagation();
          onChangeBlocks(moveBlockInTree(blocks, blk.id, -1));
        }}
      >
        <ArrowUp size={11} />
      </button>
      <button
        type="button"
        className="btn btn-icon-sm btn-ghost"
        title={isDe ? 'Nach unten' : 'Move down'}
        onClick={(e) => {
          e.stopPropagation();
          onChangeBlocks(moveBlockInTree(blocks, blk.id, 1));
        }}
      >
        <ArrowDown size={11} />
      </button>
      <button
        type="button"
        className="btn btn-icon-sm btn-ghost"
        title={isDe ? 'Block entfernen' : 'Remove block'}
        onClick={(e) => {
          e.stopPropagation();
          if (target.parentId === blk.id) {
            setTarget({ parentId: null, slot: 'children', label: t.blocks.hatTitle });
          }
          onChangeBlocks(removeBlockFromTree(blocks, blk.id));
        }}
      >
        <Trash2 size={11} />
      </button>
    </span>
  );

  const renderStack = (list: ScratchBlock[]) =>
    list.map((blk) => {
      const isRunningNow = activeBlockId === blk.id;

      if (blk.type === 'forever' || blk.type === 'repeat') {
        const targeted = target.parentId === blk.id && target.slot === 'children';
        return (
          <div key={blk.id} className={`scratch-c-block cat-control ${isRunningNow ? 'executing' : ''}`}>
            <div className="scratch-block-head">
              <div className="scratch-block-content">
                <span className="scratch-kw">
                  {blk.type === 'forever' ? t.blocks.lblForever : t.blocks.lblRepeat}
                </span>
                {blk.type === 'repeat' && (
                  <>
                    <input
                      className="scratch-inline-input mono"
                      type="number"
                      min={1}
                      max={99}
                      style={{ width: 48 }}
                      value={blk.times}
                      onChange={(e) =>
                        onChangeBlocks(
                          updateBlockInTree(blocks, blk.id, (b) =>
                            b.type === 'repeat' ? { ...b, times: Number(e.target.value) || 1 } : b
                          )
                        )
                      }
                    />
                    <span>{t.blocks.lblTimes}</span>
                  </>
                )}
              </div>
              <div className="flex-row" style={{ gap: 4 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${targeted ? 'btn-active' : 'btn-ghost'}`}
                  style={{ height: 24, padding: '0 7px', fontSize: 11 }}
                  onClick={() =>
                    setTarget({
                      parentId: blk.id,
                      slot: 'children',
                      label:
                        blk.type === 'forever'
                          ? t.blocks.lblForever
                          : `${t.blocks.lblRepeat} ${blk.times}`,
                    })
                  }
                >
                  {t.blocks.addInside}
                </button>
                {renderBlockActions(blk)}
              </div>
            </div>

            <div className={`scratch-c-body ${targeted ? 'targeted' : ''}`}>
              {blk.children.length > 0 ? (
                renderStack(blk.children)
              ) : (
                <div className="scratch-empty-slot">···</div>
              )}
            </div>
            <div className="scratch-c-foot" />
          </div>
        );
      }

      if (blk.type === 'if_else') {
        const thenTargeted = target.parentId === blk.id && target.slot === 'thenChildren';
        const elseTargeted = target.parentId === blk.id && target.slot === 'elseChildren';
        return (
          <div key={blk.id} className={`scratch-c-block cat-control ${isRunningNow ? 'executing' : ''}`}>
            <div className="scratch-block-head">
              <div className="scratch-block-content">
                <span className="scratch-kw">{t.blocks.lblIf}</span>
                {renderConditionPill(blk.condition, (nextCond) =>
                  onChangeBlocks(
                    updateBlockInTree(blocks, blk.id, (b) =>
                      b.type === 'if_else' ? { ...b, condition: nextCond } : b
                    )
                  )
                )}
                <span className="scratch-kw">{t.blocks.lblThen}</span>
              </div>
              <div className="flex-row" style={{ gap: 4 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${thenTargeted ? 'btn-active' : 'btn-ghost'}`}
                  style={{ height: 24, padding: '0 7px', fontSize: 11 }}
                  onClick={() =>
                    setTarget({
                      parentId: blk.id,
                      slot: 'thenChildren',
                      label: `${t.blocks.lblIf} → ${t.blocks.lblThen}`,
                    })
                  }
                >
                  {t.blocks.addThen}
                </button>
                {renderBlockActions(blk)}
              </div>
            </div>

            <div className={`scratch-c-body ${thenTargeted ? 'targeted' : ''}`}>
              {blk.thenChildren.length > 0 ? (
                renderStack(blk.thenChildren)
              ) : (
                <div className="scratch-empty-slot">···</div>
              )}
            </div>

            {blk.showElse && (
              <>
                <div className="scratch-c-mid">
                  <span className="scratch-kw">{t.blocks.lblElse}</span>
                  <button
                    type="button"
                    className={`btn btn-sm ${elseTargeted ? 'btn-active' : 'btn-ghost'}`}
                    style={{ height: 22, padding: '0 7px', fontSize: 11 }}
                    onClick={() =>
                      setTarget({
                        parentId: blk.id,
                        slot: 'elseChildren',
                        label: `${t.blocks.lblIf} → ${t.blocks.lblElse}`,
                      })
                    }
                  >
                    {t.blocks.addElse}
                  </button>
                </div>
                <div className={`scratch-c-body ${elseTargeted ? 'targeted' : ''}`}>
                  {blk.elseChildren.length > 0 ? (
                    renderStack(blk.elseChildren)
                  ) : (
                    <div className="scratch-empty-slot">···</div>
                  )}
                </div>
              </>
            )}

            <div className="scratch-c-foot" />
          </div>
        );
      }

      const catClass =
        blk.type === 'wait'
          ? 'cat-control'
          : blk.type === 'set_motor' || blk.type === 'stop_motors' || blk.type === 'set_servo'
            ? 'cat-motion'
            : 'cat-output';

      return (
        <div key={blk.id} className={`scratch-block ${catClass} ${isRunningNow ? 'executing' : ''}`}>
          <div className="scratch-block-content">
            {blk.type === 'wait' && (
              <>
                <span>{t.blocks.lblWait}</span>
                <input
                  className="scratch-inline-input mono"
                  type="number"
                  step="0.1"
                  min="0.05"
                  style={{ width: 56 }}
                  value={blk.seconds}
                  onChange={(e) =>
                    onChangeBlocks(
                      updateBlockInTree(blocks, blk.id, (b) =>
                        b.type === 'wait' ? { ...b, seconds: Number(e.target.value) || 0.1 } : b
                      )
                    )
                  }
                />
                <span>{t.blocks.lblSeconds}</span>
              </>
            )}

            {blk.type === 'set_motor' && (
              <>
                <span>{t.blocks.lblSetMotor}</span>
                <select
                  className="scratch-inline-select mono"
                  value={blk.motor}
                  onChange={(e) =>
                    onChangeBlocks(
                      updateBlockInTree(blocks, blk.id, (b) =>
                        b.type === 'set_motor' ? { ...b, motor: e.target.value as 'M1' | 'M2' } : b
                      )
                    )
                  }
                >
                  <option value="M1">M1</option>
                  <option value="M2">M2</option>
                </select>
                <span>{t.blocks.lblSpeed}</span>
                <input
                  className="scratch-inline-input mono"
                  type="number"
                  min={-100}
                  max={100}
                  step={5}
                  style={{ width: 58 }}
                  value={blk.speed}
                  onChange={(e) =>
                    onChangeBlocks(
                      updateBlockInTree(blocks, blk.id, (b) =>
                        b.type === 'set_motor' ? { ...b, speed: Number(e.target.value) || 0 } : b
                      )
                    )
                  }
                />
                <span className="mono">%</span>
              </>
            )}

            {blk.type === 'stop_motors' && <span>{t.blocks.lblStopMotors}</span>}

            {blk.type === 'set_servo' && (
              <>
                <span>{t.blocks.lblSetServo}</span>
                <select
                  className="scratch-inline-select mono"
                  value={blk.servo}
                  onChange={(e) =>
                    onChangeBlocks(
                      updateBlockInTree(blocks, blk.id, (b) =>
                        b.type === 'set_servo'
                          ? { ...b, servo: e.target.value as 'S1' | 'S2' | 'S3' | 'S4' }
                          : b
                      )
                    )
                  }
                >
                  <option value="S1">S1</option>
                  <option value="S2">S2</option>
                  <option value="S3">S3</option>
                  <option value="S4">S4</option>
                </select>
                <span>{t.blocks.lblAngle}</span>
                <input
                  className="scratch-inline-input mono"
                  type="number"
                  min={0}
                  max={180}
                  step={5}
                  style={{ width: 56 }}
                  value={blk.angle}
                  onChange={(e) =>
                    onChangeBlocks(
                      updateBlockInTree(blocks, blk.id, (b) =>
                        b.type === 'set_servo' ? { ...b, angle: Number(e.target.value) || 90 } : b
                      )
                    )
                  }
                />
                <span className="mono">°</span>
              </>
            )}

            {blk.type === 'set_neopixel' && (
              <>
                <span>{t.blocks.lblSetNeoPixel}</span>
                <select
                  className="scratch-inline-select"
                  value={blk.color}
                  onChange={(e) =>
                    onChangeBlocks(
                      updateBlockInTree(blocks, blk.id, (b) =>
                        b.type === 'set_neopixel'
                          ? { ...b, color: e.target.value as BlockColorChoice }
                          : b
                      )
                    )
                  }
                >
                  <option value="blue">{t.programming.colorBlue}</option>
                  <option value="green">{t.programming.colorGreen}</option>
                  <option value="red">{t.programming.colorRed}</option>
                  <option value="white">{isDe ? 'Weiss' : 'White'}</option>
                  <option value="off">{t.programming.colorOff}</option>
                </select>
              </>
            )}

            {blk.type === 'beep_buzzer' && (
              <>
                <span>{t.blocks.lblBeep}</span>
                <input
                  className="scratch-inline-input mono"
                  type="number"
                  min={200}
                  max={4000}
                  step={100}
                  style={{ width: 64 }}
                  value={blk.freq}
                  onChange={(e) =>
                    onChangeBlocks(
                      updateBlockInTree(blocks, blk.id, (b) =>
                        b.type === 'beep_buzzer' ? { ...b, freq: Number(e.target.value) || 1760 } : b
                      )
                    )
                  }
                />
                <span className="mono">Hz</span>
                <span>{t.blocks.lblForMs}</span>
                <input
                  className="scratch-inline-input mono"
                  type="number"
                  min={40}
                  max={2000}
                  step={40}
                  style={{ width: 58 }}
                  value={blk.ms}
                  onChange={(e) =>
                    onChangeBlocks(
                      updateBlockInTree(blocks, blk.id, (b) =>
                        b.type === 'beep_buzzer' ? { ...b, ms: Number(e.target.value) || 160 } : b
                      )
                    )
                  }
                />
                <span className="mono">ms</span>
              </>
            )}

            {blk.type === 'print_msg' && (
              <>
                <span>{t.blocks.lblPrint}</span>
                <input
                  className="scratch-inline-input mono"
                  type="text"
                  style={{ width: 170 }}
                  value={blk.text}
                  onChange={(e) =>
                    onChangeBlocks(
                      updateBlockInTree(blocks, blk.id, (b) =>
                        b.type === 'print_msg' ? { ...b, text: e.target.value } : b
                      )
                    )
                  }
                />
              </>
            )}
          </div>
          {renderBlockActions(blk)}
        </div>
      );
    });

  return (
    <div className="blocks-stage-wrap">
      {/* Cleaner, beginner-friendly Blocks Toolbar */}
      <div className="code-toolbar">
        <div className="flex-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <label className="field-label" htmlFor="blocks-preset-select">
            {t.blocks.presetLabel}
          </label>
          <select
            id="blocks-preset-select"
            className="select select-sm"
            value={selectedPreset}
            onChange={(e) => applyPreset(e.target.value as 'wro' | 'blink' | 'drive')}
          >
            <option value="wro">{t.blocks.presetWro}</option>
            <option value="blink">{t.blocks.presetBlink}</option>
            <option value="drive">{t.blocks.presetDrive}</option>
          </select>

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => {
              onChangeBlocks([]);
              setTarget({ parentId: null, slot: 'children', label: t.blocks.hatTitle });
            }}
            title={t.blocks.clearBlocks}
          >
            <Trash2 size={12} />
            <span>{t.blocks.clearBlocks}</span>
          </button>
        </div>

        <div className="flex-row" style={{ gap: 8 }}>
          {isArduino ? (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={onOpenCodeTab}
            >
              <Play size={11} />
              <span>{isDe ? 'Arduino C++ (.ino) anzeigen' : 'View Arduino C++ (.ino)'}</span>
            </button>
          ) : (
            <>
              {isRunningBlocks ? (
                <button type="button" className="btn btn-sm btn-danger" onClick={onStopBlocks}>
                  <Square size={11} />
                  <span>{t.blocks.stopBlocks}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm btn-ok"
                  disabled={!isActive}
                  onClick={onRunBlocks}
                  title={
                    !isActive
                      ? isDe
                        ? 'Board verbinden oder Simulation starten'
                        : 'Connect a board or start Simulation'
                      : undefined
                  }
                >
                  <Play size={11} />
                  <span>{t.blocks.runBlocks}</span>
                </button>
              )}

              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={!isActive || isUploading}
                onClick={onUploadMain}
              >
                {isUploading ? <Loader2 size={12} className="icon-spin" /> : <Upload size={12} />}
                <span>{t.programming.uploadMain}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Palette + Scratch Workspace */}
      <div className="blocks-workspace-grid">
        <aside className="blocks-palette">
          <div className="blocks-palette-target">
            <span className="field-label">{t.blocks.paletteTitle}</span>
            <span style={{ fontSize: 11, color: 'var(--accent-bright)' }}>
              {isDe ? 'Einfügen in:' : 'Insert into:'} {target.label}
            </span>
          </div>

          <div className="blocks-cat-group">
            <div className="blocks-cat-title">{t.blocks.catControl}</div>
            <button type="button" className="palette-chip cat-control" onClick={() => snapBlock('forever')}>
              <Plus size={11} /> {t.blocks.lblForever}
            </button>
            <button type="button" className="palette-chip cat-control" onClick={() => snapBlock('repeat')}>
              <Plus size={11} /> {t.blocks.lblRepeat} 4 {t.blocks.lblTimes}
            </button>
            <button type="button" className="palette-chip cat-control" onClick={() => snapBlock('if_else', false)}>
              <Plus size={11} /> {t.blocks.lblIf} ··· {t.blocks.lblThen}
            </button>
            <button type="button" className="palette-chip cat-control" onClick={() => snapBlock('if_else', true)}>
              <Plus size={11} /> {t.blocks.lblIf} / {t.blocks.lblElse}
            </button>
            <button type="button" className="palette-chip cat-control" onClick={() => snapBlock('wait')}>
              <Plus size={11} /> {t.blocks.lblWait} 0.5 {t.blocks.lblSeconds}
            </button>
          </div>

          <div className="blocks-cat-group">
            <div className="blocks-cat-title">{t.blocks.catMotion}</div>
            <button type="button" className="palette-chip cat-motion" onClick={() => snapBlock('set_motor')}>
              <Plus size={11} /> {t.blocks.lblSetMotor} M1 65%
            </button>
            <button type="button" className="palette-chip cat-motion" onClick={() => snapBlock('stop_motors')}>
              <Plus size={11} /> {t.blocks.lblStopMotors}
            </button>
            <button type="button" className="palette-chip cat-motion" onClick={() => snapBlock('set_servo')}>
              <Plus size={11} /> {t.blocks.lblSetServo} S4 120°
            </button>
          </div>

          <div className="blocks-cat-group">
            <div className="blocks-cat-title">{t.blocks.catOutput}</div>
            <button type="button" className="palette-chip cat-output" onClick={() => snapBlock('set_neopixel')}>
              <Plus size={11} /> {t.blocks.lblSetNeoPixel}
            </button>
            <button type="button" className="palette-chip cat-output" onClick={() => snapBlock('beep_buzzer')}>
              <Plus size={11} /> {t.blocks.lblBeep}
            </button>
            <button type="button" className="palette-chip cat-output" onClick={() => snapBlock('print_msg')}>
              <Plus size={11} /> {t.blocks.lblPrint}
            </button>
          </div>
        </aside>

        <div className="blocks-canvas">
          <div className="scratch-stack">
            <div
              className={`scratch-hat ${target.parentId === null ? 'targeted' : ''}`}
              onClick={() =>
                setTarget({ parentId: null, slot: 'children', label: t.blocks.hatTitle })
              }
              title={
                isDe
                  ? 'Klicken, um neue Blöcke auf oberster Ebene einzufügen'
                  : 'Click to insert new blocks at top level'
              }
            >
              <Play size={12} />
              <span>{t.blocks.hatTitle}</span>
            </div>

            {blocks.length > 0 ? (
              renderStack(blocks)
            ) : (
              <div className="empty-state">{t.blocks.emptyHint}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
