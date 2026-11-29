import { cloneElement, isValidElement, useEffect, useId, useState, type ReactNode, type ReactElement } from 'react';
import { X, Lock, Trash2, RefreshCw, Sparkles } from 'lucide-react';
import { dimensions, type Asset, type Settings, type Shot } from './domain';
import { qualityDecision, usableWindows } from './quality';
import { needsSmartCrop, suggestFraming } from './framing';

export function Modal({ title, children, close, wide = false }: { title: string; children: ReactNode; close: () => void; wide?: boolean }) {
  useEffect(() => {
    const old = document.activeElement as HTMLElement | null;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') {
        const items = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"] button, [role="dialog"] input, [role="dialog"] select, [role="dialog"] textarea, [role="dialog"] a')).filter(el => !el.hasAttribute('disabled'));
        if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items.at(-1)?.focus(); }
        else if (!e.shiftKey && document.activeElement === items.at(-1)) { e.preventDefault(); items[0]?.focus(); }
      }
    };
    document.addEventListener('keydown', handler);
    document.querySelector<HTMLElement>('[role="dialog"] input, [role="dialog"] button')?.focus();
    return () => { document.removeEventListener('keydown', handler); old?.focus(); };
  }, []);
  return <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <section role="dialog" aria-modal="true" aria-label={title} className={'modal ' + (wide ? 'wide' : '')}>
      <header><h2>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={close}><X size={20}/></button></header>
      {children}
    </section>
  </div>;
}
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>
    {isValidElement(children) ? cloneElement(children as ReactElement<Record<string, unknown>>, { id, 'aria-describedby': hint ? id + '-hint' : undefined }) : children}
    {hint && <small id={id + '-hint'}>{hint}</small>}</div>;
}
export function SettingsDialog({ value, save, close, storageLabel, clearWorkspace }: {
  value: Settings; save: (s: Settings) => void; close: () => void; storageLabel: string; clearWorkspace: () => void;
}) {
  const [s, set] = useState(value);
  const update = <K extends keyof Settings>(key: K, val: Settings[K]) => set(old => ({ ...old, [key]: val }));
  const { width, height } = dimensions(s);
  return <Modal title="Make it your film" close={close} wide>
    <p className="muted">Set the pace, the frame, and your AI allowance. These settings stay with this project.</p>
    <div className="settings-grid">
      <Field label="Target duration (seconds)"><input type="number" min="3" max={s.maxDuration} value={s.duration} onChange={e => update('duration', +e.target.value)}/></Field>
      <Field label="Duration ceiling (seconds)" hint="Adjustable; longer films need more time and storage."><input type="number" min="3" max="3600" value={s.maxDuration} onChange={e => update('maxDuration', +e.target.value)}/></Field>
      <Field label="Output shape"><select value={s.aspect} onChange={e => update('aspect', e.target.value as Settings['aspect'])}><option value="landscape">Landscape · 16:9</option><option value="portrait">Portrait · 9:16</option><option value="square">Square · 1:1</option></select></Field>
      <Field label="Resolution" hint={width + ' × ' + height + ' pixels; support depends on your device.'}><select value={s.resolution} onChange={e => update('resolution', +e.target.value)}>{[480,720,1080,1440,2160].map(n => <option key={n} value={n}>{n}p</option>)}</select></Field>
      <Field label="Frame rate"><select value={s.fps} onChange={e => update('fps', +e.target.value as Settings['fps'])}>{[24,30,60].map(n => <option key={n} value={n}>{n} fps</option>)}</select></Field>
      <Field label="Average shot length (seconds)"><input type="number" min="1" max="20" value={s.averageShot} onChange={e => update('averageShot', +e.target.value)}/></Field>
      <Field label="Maximum shots per source"><input type="number" min="1" max="10" value={s.maxPerSource} onChange={e => update('maxPerSource', +e.target.value)}/></Field>
      <Field label="Mixed orientations" hint="Smart framing prefers a deliberate crop around the main subject. Partial crops keep more of the subject with a smaller soft background; full-image fitting is reserved for essential content."><select value={s.fit} onChange={e => update('fit', e.target.value as Settings['fit'])}><option value="auto">Smart framing · per shot</option><option value="blur">Fit with soft background</option><option value="contain">Fit with dark bars</option><option value="cover">Crop to fill</option></select></Field>
      <Field label="Editing style"><select value={s.editStyle} onChange={e => update('editStyle', e.target.value as Settings['editStyle'])}><option value="cinematic">Cinematic · varied and deliberate</option><option value="energetic">Energetic · shorter, lively moments</option><option value="reflective">Reflective · more breathing room</option></select></Field>
      <Field label="Analysis depth" hint="Quick samples fewer sequences; Thorough checks more moments and revisits uncertain or promising videos."><select value={s.analysisDepth} onChange={e => update('analysisDepth', e.target.value as Settings['analysisDepth'])}><option value="quick">Quick · shorter initial scan</option><option value="thorough">Thorough · closer inspection</option></select></Field>
      <Field label="Capture quality" hint="Affects new shot selection. Must-use favorites can override quality screening."><select value={s.qualityPreference} onChange={e => update('qualityPreference', e.target.value as Settings['qualityPreference'])}><option value="balanced">Balanced · prefer clean footage</option><option value="strict">Strict · strongest captures</option><option value="inclusive">Include more · keep weaker moments eligible</option></select></Field>
      <Field label="Music volume"><input type="range" min="0" max="1" step="0.01" value={s.musicVolume} onChange={e => update('musicVolume', +e.target.value)}/></Field>
      <Field label="Original audio volume"><input type="range" min="0" max="1" step="0.01" value={s.originalVolume} onChange={e => update('originalVolume', +e.target.value)}/></Field>
      <Field label="Ending fade (seconds)"><input type="number" min="0" max="5" step="0.5" value={s.fade} onChange={e => update('fade', +e.target.value)}/></Field>
      <Field label="AI allowance (US$)" hint="Includes analysis, story, and chat. This is a request allowance, not an account billing cap."><input type="number" min="0" max="100" step="0.25" value={s.budget} onChange={e => update('budget', +e.target.value)}/></Field>
    </div>
    <div className="check-row"><label><input type="checkbox" checked={s.chronological} onChange={e => update('chronological', e.target.checked)}/> Keep chronological order</label>
      <label><input type="checkbox" checked={s.captions} onChange={e => update('captions', e.target.checked)}/> Show captions</label>
      <label><input type="checkbox" checked={s.motion} onChange={e => update('motion', e.target.checked)}/> Gentle photo motion</label></div>
    <details className="advanced"><summary>AI models and cost estimates</summary>
      <p className="muted">Prices are per million tokens. Review current provider pricing when changing models. Video analysis uses image samples.</p>
      <div className="settings-grid">
        <Field label="Analysis model"><input value={s.visionModel} onChange={e => update('visionModel', e.target.value)}/></Field>
        <Field label="Story model"><input value={s.plannerModel} onChange={e => update('plannerModel', e.target.value)}/></Field>
        <Field label="Analysis input price"><input type="number" min="0" step="0.01" value={s.visionInputPrice} onChange={e => update('visionInputPrice', +e.target.value)}/></Field>
        <Field label="Analysis output price"><input type="number" min="0" step="0.01" value={s.visionOutputPrice} onChange={e => update('visionOutputPrice', +e.target.value)}/></Field>
        <Field label="Story input price"><input type="number" min="0" step="0.1" value={s.plannerInputPrice} onChange={e => update('plannerInputPrice', +e.target.value)}/></Field>
        <Field label="Story output price"><input type="number" min="0" step="0.1" value={s.plannerOutputPrice} onChange={e => update('plannerOutputPrice', +e.target.value)}/></Field>
        <Field label="Concurrent AI requests" hint="Automatic adapts to this device; lower this if your account hits rate limits."><select value={s.analysisConcurrency} onChange={e => update('analysisConcurrency', +e.target.value)}><option value="0">Automatic</option>{[1,2,3,4,5,6].map(n => <option key={n} value={n}>{n}</option>)}</select></Field>
        <Field label="Initial samples per video" hint="Quick uses at most three; Thorough uses this setting and can inspect promising longer videos more closely."><input type="number" min="2" max="12" value={s.samples} onChange={e => update('samples', +e.target.value)}/></Field>
      </div>
      <a href="https://developers.openai.com/api/docs/pricing" target="_blank" rel="noreferrer">OpenAI pricing</a>
    </details>
    <details className="advanced"><summary>Local workspace</summary>
      <p>{storageLabel || 'Project data is stored on this device.'} Download a project backup to keep important edits.
        Clearing this workspace removes saved project data, cached analyses, and uploaded music. Original media files are untouched.</p>
      <button className="button secondary danger" onClick={clearWorkspace}>Clear local workspace</button>
    </details>
    <p className="muted small-text">Output, captions, framing, and audio apply to the existing edit. New story preferences take effect when you create or rewrite the story. Locked shots keep their individual trims and styling.</p>
    <footer><button className="button secondary" onClick={close}>Cancel</button><button className="button primary" onClick={() => save(s)}>Apply settings</button></footer>
  </Modal>;
}
export function AssetDialog({ asset, linked, save, refine, close, settings, disabled = false }: {
  asset: Asset; linked: boolean; save: (asset: Asset) => void; refine: () => void; close: () => void; settings: Settings; disabled?: boolean;
}) {
  const [date, setDate] = useState(asset.captureDate ? new Date(new Date(asset.captureDate).getTime() - new Date(asset.captureDate).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
  const [initialDate] = useState(date);
  return <Modal title="A closer look" close={close}>
    {asset.thumbnail && <img className="inspector-image" src={asset.thumbnail} alt={asset.analysis?.summary || asset.name}/>}
    <p className="filename">{asset.name}</p>
    <div className="pill-row"><span className="pill">{asset.width} × {asset.height}</span><span className="pill">{asset.kind}</span><span className="pill">{linked ? 'Linked on this device' : 'Relink source file'}</span></div>
    {asset.issue && <p className="notice">{asset.issue}</p>}
    {asset.technical && <details className="advanced"><summary>Capture quality and usable moments</summary>
      <p className="muted small-text">Local estimates from {asset.technical.inspectedFrames} small frames. Long videos are sampled in short sequences; uninspected moments and unreliable motion measurements remain unknown.</p>
      {asset.technical.windows.map(w => <p className="highlight-line" key={w.id}><strong>{asset.kind === 'video' ? w.start.toFixed(1) + '–' + w.end.toFixed(1) + 's · ' : ''}{w.motion === 'unknown' ? 'Motion unassessed' : w.motion + ' image motion (estimate)'}</strong><br/>
        {qualityDecision(asset, w, settings).usable ? 'Eligible' : 'Below your quality preference'} · {qualityDecision(asset, w, settings).reasons.join(' · ') || 'No strong capture concern detected'}</p>)}
      <p>{usableWindows(asset, settings).length} eligible {asset.kind === 'photo' ? 'photo' : 'source ranges'}. Must-use and Include more can override screening.</p>
    </details>}
    {asset.analysis?.framing && <p className="muted small-text">Composition: {asset.analysis.framing.reason}</p>}
    <Field label="Capture date and time" hint={'Date source: ' + asset.dateSource + '. File/container dates may be approximate.'}>
      <input type="datetime-local" value={date} disabled={disabled} onChange={e => setDate(e.target.value)}/>
    </Field>
    <div className="check-row">
      <label><input type="checkbox" checked={asset.included} disabled={disabled || asset.status !== 'ready'} onChange={e => save({ ...asset, included: e.target.checked })}/> Include in the film</label>
      <label><input type="checkbox" checked={asset.mustUse} disabled={disabled} onChange={e => save({ ...asset, mustUse: e.target.checked, included: e.target.checked || asset.included })}/> Must-use moment</label>
    </div>
    {asset.analysis ? <><h3>What VideoBot noticed</h3><p>{asset.analysis.summary}</p>
      <div className="pill-row">{asset.analysis.tags.map(tag => <span className="pill" key={tag}>{tag}</span>)}</div>
      {asset.analysis.highlights.map((h, i) => <p className="highlight-line" key={i}>{asset.kind === 'video' && <strong>{h.start.toFixed(1)}–{h.end.toFixed(1)}s · </strong>}{h.description}</p>)}
    </> : <p className="muted">AI analysis will find themes and useful moments in this media.</p>}
    <footer>{asset.kind === 'video' && <button className="button secondary" disabled={!linked || disabled} onClick={refine}>Inspect highlights</button>}
      <button className="button primary" onClick={() => {
        if (date !== initialDate && !disabled) save({ ...asset, captureDate: date ? new Date(date).toISOString() : null, dateSource: 'manual' });
        close();
      }}>Done</button></footer>
  </Modal>;
}
export function ShotInspector({ shot, asset, settings, save, remove, unlock, alternative, refineCrop, disabled = false }: {
  shot: Shot; asset: Asset; settings: Settings; save: (s: Shot) => void; remove: () => void; unlock: () => void;
  alternative: () => void; refineCrop: () => void; disabled?: boolean;
}) {
  const [s, set] = useState(shot);
  useEffect(() => set(shot), [shot]);
  return <fieldset className="shot-inspector" disabled={disabled}>
    <div className="section-heading"><div><span className="eyebrow">Selected moment</span><h3>{asset.analysis?.tags[0] || asset.name}</h3></div>
      <button className={'button small ' + (shot.locked ? 'primary' : 'secondary')} onClick={unlock}><Lock size={14}/>{shot.locked ? 'Unlock' : 'Lock shot'}</button></div>
    <div className="settings-grid">
      <Field label="Caption"><input disabled={shot.locked} maxLength={240} value={s.caption} onChange={e => set({ ...s, caption: e.target.value })}/></Field>
      {asset.kind === 'video' ? <><Field label="Source start (seconds)"><input disabled={shot.locked} type="number" min="0" max={asset.duration} step="0.1" value={s.sourceIn} onChange={e => set({ ...s, sourceIn: +e.target.value })}/></Field>
        <Field label="Source end (seconds)"><input disabled={shot.locked} type="number" min="0" max={asset.duration} step="0.1" value={s.sourceOut} onChange={e => set({ ...s, sourceOut: +e.target.value })}/></Field></>
        : <Field label="Hold for (seconds)"><input disabled={shot.locked} type="number" min="0.1" max="300" step="0.1" value={s.duration} onChange={e => set({ ...s, duration: +e.target.value })}/></Field>}
      <Field label="Image fit"><select disabled={shot.locked} value={s.framingMode === 'auto' ? 'auto' : s.fit} onChange={e => set(e.target.value === 'auto' ? { ...s, ...suggestFraming(asset, { ...settings, fit: 'auto' }, s.framing) }
        : { ...s, fit: e.target.value as Shot['fit'], cropFill: e.target.value === 'blur' && s.fit !== 'blur' ? 0 : s.cropFill, framingMode: 'manual', framingReason: 'Your shot framing override.' })}><option value="auto">Smart framing</option><option value="blur">Soft background</option><option value="contain">Dark bars</option><option value="cover">Crop to fill</option></select></Field>
      {s.fit === 'blur' && <Field label="Crop amount" hint={Math.round((s.cropFill ?? 0) * 100) + '% · whole clip → fully filled'}><input disabled={shot.locked} type="range" min="0" max="1" step="0.01" value={s.cropFill ?? 0} onChange={e => set({ ...s, cropFill: +e.target.value, framingMode: 'manual', framingReason: 'Your soft-background crop.' })}/></Field>}
      {s.fit === 'cover' && <Field label="Crop zoom" hint={(s.cropZoom ?? 1).toFixed(2) + '×'}><input disabled={shot.locked} type="range" min="1" max="3" step="0.01" value={s.cropZoom ?? 1} onChange={e => set({ ...s, cropZoom: +e.target.value, framingMode: 'manual', framingReason: 'Your crop zoom.' })}/></Field>}
      {(s.fit === 'cover' || s.fit === 'blur') && <><Field label="Crop center · horizontal"><input disabled={shot.locked} type="range" min="0" max="1" step="0.01" value={s.focalX ?? .5} onChange={e => set({ ...s, focalX: +e.target.value, framingMode: 'manual', framingReason: 'Your crop center.' })}/></Field>
        <Field label="Crop center · vertical"><input disabled={shot.locked} type="range" min="0" max="1" step="0.01" value={s.focalY ?? .5} onChange={e => set({ ...s, focalY: +e.target.value, framingMode: 'manual', framingReason: 'Your crop center.' })}/></Field></>}
      <Field label="Original sound"><input disabled={shot.locked || !asset.hasAudio} type="range" min="0" max="1" step="0.01" value={s.volume} onChange={e => set({ ...s, volume: +e.target.value })}/></Field>
      {asset.kind === 'photo' && <label className="check-label"><input disabled={shot.locked} type="checkbox" checked={s.motion} onChange={e => set({ ...s, motion: e.target.checked })}/> Gentle motion</label>}
    </div>
    <button className="text-button" disabled={shot.locked || !needsSmartCrop(asset, settings)} title="Available when source and output orientations differ. Uses a few image samples and your AI allowance to refine this shot’s crop" onClick={refineCrop}><Sparkles size={14}/>Refine crop with AI</button>
    <p className="muted small-text">{s.role ? s.role + ' · ' : ''}{s.framingReason || 'Your framing preference.'}
      {s.usableIn != null && s.usableOut != null && asset.kind === 'video' ? ' Usable source: ' + s.usableIn.toFixed(1) + '–' + s.usableOut.toFixed(1) + 's.' : ''}
      {s.eventIn != null && s.eventOut != null ? ' Protected action: ' + s.eventIn.toFixed(1) + '–' + s.eventOut.toFixed(1) + 's.' : ''}</p>
    <div className="action-row"><div className="shot-actions"><button className="button secondary danger" disabled={shot.locked} onClick={remove}><Trash2 size={15}/>Remove shot</button>
      <button className="button secondary" disabled={shot.locked} onClick={alternative}><RefreshCw size={15}/>Auto choose alternative</button></div>
      <button className="button primary" disabled={shot.locked} onClick={() => save(s)}>Apply shot changes</button></div>
  </fieldset>;
}
