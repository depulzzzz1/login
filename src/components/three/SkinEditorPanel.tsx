import { useRef, type ChangeEvent } from 'react';
import { Download, ImagePlus, Palette, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import {
  ALL_PARTS_ID,
  COLOR_SWATCHES,
  SKIN_PRESETS,
  type EditableMaterialEntry,
  type MaterialSurfaceEdit,
} from './skinEditor';

interface SkinEditorPanelProps {
  open: boolean;
  onClose: () => void;
  assetSource: 'glb' | 'procedural';
  modelLabel: string;
  entries: EditableMaterialEntry[];
  selectedId: string;
  onSelectId: (id: string) => void;
  activeEdit: MaterialSurfaceEdit;
  activeHasCustomTexture: boolean;
  activePresetId: string | null;
  exporting: boolean;
  statusMessage: string | null;
  onChangeEdit: (patch: Partial<MaterialSurfaceEdit>) => void;
  onApplyPreset: (presetId: string) => void;
  onUploadTexture: (file: File) => void;
  onClearTexture: () => void;
  onResetAll: () => void;
  onExportGlb: () => void;
}

export function SkinEditorPanel({
  open,
  onClose,
  assetSource,
  modelLabel,
  entries,
  selectedId,
  onSelectId,
  activeEdit,
  activeHasCustomTexture,
  activePresetId,
  exporting,
  statusMessage,
  onChangeEdit,
  onApplyPreset,
  onUploadTexture,
  onClearTexture,
  onResetAll,
  onExportGlb,
}: SkinEditorPanelProps) {
  const textureInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const selectedEntry = entries.find((e) => e.id === selectedId);
  const canAdjustPbr = selectedId === ALL_PARTS_ID || Boolean(selectedEntry?.isPbr);

  const handleTexturePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onUploadTexture(file);
  };

  return (
    <aside
      data-testid="skin-editor-panel"
      aria-label="3D Skin Editor"
      className="fixed inset-x-3 bottom-3 z-50 flex max-h-[60vh] flex-col overflow-hidden rounded-[26px] border border-[#DDD4F2] bg-white shadow-[0_24px_60px_-16px_rgba(45,30,98,0.24)] sm:inset-x-auto sm:bottom-6 sm:top-20 sm:max-h-[calc(100vh-104px)] sm:w-[460px] lg:w-[500px] sm:right-[max(24px,calc((100vw-1160px)/2+32px))]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[#ECE6FA] px-5 py-3.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#6B52CC]">
            <Palette className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#231F36] leading-tight">Skin Editor</h2>
            <p className="truncate text-[11px] text-[#7B7396]">
              {assetSource === 'glb' ? `GLB: ${modelLabel}` : 'Built-in 3D Character'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close skin editor"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E6DFFA] text-[#665F80] transition-colors hover:bg-[#F7F4FD] hover:text-[#231F36] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Skin Presets */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#3C2F6B]">
            <Sparkles className="h-3.5 w-3.5 text-[#6B52CC]" aria-hidden="true" />
            <span>Quick presets</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {SKIN_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.id)}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[#6B52CC] bg-[#F4F0FF] text-[#3C2F6B]'
                      : 'border-[#E6DFFA] bg-white text-[#5D5676] hover:bg-[#FAF8FF] hover:border-[#CFC3EE]'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/10"
                    style={{ backgroundColor: preset.swatch }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Target Part Selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#3C2F6B]">
            <span>Target part</span>
            <span className="font-normal text-[#7B7396]">{entries.length} materials</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onSelectId(ALL_PARTS_ID)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                selectedId === ALL_PARTS_ID
                  ? 'border-[#6B52CC] bg-[#6B52CC] text-white'
                  : 'border-[#E6DFFA] bg-[#FAF8FF] text-[#5D5676] hover:border-[#CBBCEB]'
              }`}
            >
              All parts
            </button>
            {entries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => onSelectId(entry.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  selectedId === entry.id
                    ? 'border-[#6B52CC] bg-[#6B52CC] text-white'
                    : 'border-[#E6DFFA] bg-white text-[#5D5676] hover:bg-[#FAF8FF] hover:border-[#CBBCEB]'
                }`}
              >
                {entry.name}
              </button>
            ))}
          </div>
        </div>

        {/* Base Color / Tint */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label htmlFor="skin-base-color" className="text-xs font-semibold text-[#3C2F6B]">
              Base color / tint
            </label>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-[#665F80]">{activeEdit.color}</span>
              <input
                id="skin-base-color"
                type="color"
                value={activeEdit.color}
                onChange={(e) => onChangeEdit({ color: e.target.value.toUpperCase() })}
                className="h-7 w-9 cursor-pointer rounded-md border border-[#DDD4F2] bg-white p-0.5"
              />
            </div>
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {COLOR_SWATCHES.map((hex) => {
              const selected = activeEdit.color.toUpperCase() === hex;
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Set color ${hex}`}
                  onClick={() => onChangeEdit({ color: hex })}
                  className={`h-7 rounded-lg border transition-transform hover:scale-105 cursor-pointer ${
                    selected ? 'border-[#6B52CC] ring-2 ring-[#6B52CC]/30' : 'border-black/10'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>
        </div>

        {/* Surface Sliders */}
        <div className="space-y-3 rounded-2xl border border-[#ECE6FA] bg-[#FCFAFF] p-3.5">
          {canAdjustPbr && (
            <>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="skin-roughness" className="font-medium text-[#3C2F6B]">
                    Roughness (matte)
                  </label>
                  <span className="font-mono text-[11px] text-[#665F80]">
                    {activeEdit.roughness.toFixed(2)}
                  </span>
                </div>
                <input
                  id="skin-roughness"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={activeEdit.roughness}
                  onChange={(e) => onChangeEdit({ roughness: Number(e.target.value) })}
                  className="h-1.5 w-full cursor-pointer accent-[#6B52CC]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="skin-metalness" className="font-medium text-[#3C2F6B]">
                    Metalness (chrome)
                  </label>
                  <span className="font-mono text-[11px] text-[#665F80]">
                    {activeEdit.metalness.toFixed(2)}
                  </span>
                </div>
                <input
                  id="skin-metalness"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={activeEdit.metalness}
                  onChange={(e) => onChangeEdit({ metalness: Number(e.target.value) })}
                  className="h-1.5 w-full cursor-pointer accent-[#6B52CC]"
                />
              </div>
            </>
          )}

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="skin-opacity" className="font-medium text-[#3C2F6B]">
                Opacity
              </label>
              <span className="font-mono text-[11px] text-[#665F80]">
                {Math.round(activeEdit.opacity * 100)}%
              </span>
            </div>
            <input
              id="skin-opacity"
              type="range"
              min={0.2}
              max={1}
              step={0.02}
              value={activeEdit.opacity}
              onChange={(e) => onChangeEdit({ opacity: Number(e.target.value) })}
              className="h-1.5 w-full cursor-pointer accent-[#6B52CC]"
            />
          </div>

          {canAdjustPbr && (
            <div className="space-y-1.5 pt-1 border-t border-[#ECE6FA]">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="skin-emissive-intensity" className="font-medium text-[#3C2F6B]">
                  Glow (emissive)
                </label>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[#665F80]">
                    {activeEdit.emissiveIntensity.toFixed(2)}
                  </span>
                  <input
                    aria-label="Glow color"
                    type="color"
                    value={activeEdit.emissive}
                    onChange={(e) => onChangeEdit({ emissive: e.target.value.toUpperCase() })}
                    className="h-6 w-7 cursor-pointer rounded border border-[#DDD4F2] bg-white p-0.5"
                  />
                </div>
              </div>
              <input
                id="skin-emissive-intensity"
                type="range"
                min={0}
                max={1.6}
                step={0.04}
                value={activeEdit.emissiveIntensity}
                onChange={(e) => onChangeEdit({ emissiveIntensity: Number(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-[#6B52CC]"
              />
            </div>
          )}
        </div>

        {/* Custom Texture Image + Wireframe */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#3C2F6B]">Custom texture</span>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#5D5676]">
              <input
                type="checkbox"
                checked={activeEdit.wireframe}
                onChange={(e) => onChangeEdit({ wireframe: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-[#CBBCEB] accent-[#6B52CC] cursor-pointer"
              />
              <span>Wireframe</span>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={textureInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleTexturePick}
              className="sr-only"
              aria-label="Upload custom skin texture image"
            />
            <button
              type="button"
              onClick={() => textureInputRef.current?.click()}
              className="flex-1 inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl border border-[#D4C9F2] bg-white px-3 py-2 text-xs font-semibold text-[#3C2F6B] transition-colors hover:bg-[#F7F4FD] cursor-pointer"
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload texture image</span>
            </button>
            {activeHasCustomTexture && (
              <button
                type="button"
                onClick={onClearTexture}
                aria-label="Remove custom texture"
                className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <p className="text-[11px] leading-relaxed text-[#7B7396]">
            Apply a PNG/JPG/WebP skin image directly onto the selected part (edits auto-save locally).
          </p>
        </div>

        {statusMessage && (
          <p role="status" aria-live="polite" className="text-xs font-medium text-[#5840B5]">
            {statusMessage}
          </p>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center gap-2 border-t border-[#ECE6FA] bg-[#FCFAFF] px-5 py-3 shrink-0">
        <button
          type="button"
          onClick={onResetAll}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#D4C9F2] bg-white px-3.5 py-2 text-xs font-semibold text-[#5840B5] transition-colors hover:bg-[#F4F0FF] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset</span>
        </button>
        <button
          type="button"
          disabled={exporting}
          onClick={onExportGlb}
          className="flex-1 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#6B52CC] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#5B42BE] disabled:opacity-60 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{exporting ? 'Exporting…' : 'Export .glb'}</span>
        </button>
      </div>
    </aside>
  );
}
