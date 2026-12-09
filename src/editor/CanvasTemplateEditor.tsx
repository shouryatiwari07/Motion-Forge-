import { useEffect, useMemo, useRef, useState } from 'react';
import { drawMotionFrame } from '../templates/PromptMotionStudio';
import { findTemplate, motionTemplates, Template } from '../templates/templates';
import { Aspect, EditorShell } from './EditorShell';
import { exportCanvasMp4, seekVideo } from './exportCanvas';
import { ChoiceField, InspectorSection, MediaField, PointPicker, RangeField, TextField } from './fields';

const FRAMES = 210;
const FPS = 30;

type Reference = { name: string; type: 'image' | 'video'; url: string };

export type CanvasEditorConfig = {
  templateId?: string;
  prompt?: string;
  aspect?: Aspect;
  reference?: Reference | null;
};

function CanvasStage({
  frame,
  aspect,
  text,
  template,
  media,
}: {
  frame: number;
  aspect: Aspect;
  text: string;
  template: Template;
  media: HTMLImageElement | HTMLVideoElement | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const width = aspect === '16:9' ? 1280 : 720;
  const height = aspect === '16:9' ? 720 : 1280;
  useEffect(() => {
    const context = ref.current?.getContext('2d');
    if (context) drawMotionFrame(context, width, height, frame, text, template, media);
  });
  return <canvas ref={ref} width={width} height={height} className="ed-canvas-el" />;
}

/** Splits on-screen text into one value per field, keeping any extra parts in the last field. */
function parseValues(template: Template, text: string) {
  const fields = template.fields ?? [];
  if (template.parseFields) return fields.map((_, i) => template.parseFields?.(text)[i] ?? '');
  const parts = text.split('|').map((part) => part.trim());
  return fields.map((_, i) => (i === fields.length - 1 ? parts.slice(i).join(' | ') : parts[i] ?? ''));
}

function composeValues(template: Template, values: string[]) {
  return template.composeFields ? template.composeFields(values) : values.map((value) => value.trim()).join(' | ');
}

function paletteSwatch(palette: NonNullable<Template['palettes']>[number]) {
  return palette.paper ? `linear-gradient(135deg, ${palette.paper} 0 50%, ${palette.accent} 50% 100%)` : palette.accent;
}

export function CanvasTemplateEditor({ config, onBack }: { config: CanvasEditorConfig; onBack: () => void }) {
  const template = findTemplate(config.templateId) ?? motionTemplates[0];
  const defaultText = template.sampleText ?? template.name;
  const fields = template.fields;
  const defaultValues = useMemo(() => parseValues(template, defaultText), [template, defaultText]);
  const [text, setText] = useState(config.prompt || defaultText);
  const [values, setValues] = useState(() => parseValues(template, config.prompt || defaultText));
  const [aspect, setAspect] = useState<Aspect>(config.aspect === '9:16' ? '9:16' : '16:9');
  const [paletteName, setPaletteName] = useState(template.defaultPalette ?? template.palettes?.[0]?.name ?? '');
  const palette = template.palettes?.find((item) => item.name === paletteName);
  const [focus, setFocus] = useState(template.focus ?? { x: 0.5, y: 0.5 });
  const [focusSize, setFocusSize] = useState(template.focusSize ?? 0.17);
  // The crop differs between 16:9 and 9:16, so each aspect keeps its own zoom.
  const [zoomByAspect, setZoomByAspect] = useState<Record<Aspect, number>>({ '16:9': 1, '9:16': 1 });
  const photoZoom = zoomByAspect[aspect];
  const styled = useMemo<Template>(
    () => ({
      ...template,
      ...(palette ? { accent: palette.accent, accent2: palette.accent2, paper: palette.paper, ink: palette.ink } : {}),
      focus,
      focusSize,
      photoZoom,
    }),
    [template, palette, focus, focusSize, photoZoom],
  );
  const onScreen = fields ? composeValues(template, values) : text;
  const edited = fields ? values.some((value, i) => value !== defaultValues[i]) : text !== defaultText;
  const resetText = () => (fields ? setValues(defaultValues) : setText(defaultText));
  const setValue = (index: number, value: string) => setValues((current) => current.map((item, i) => (i === index ? value : item)));
  const [reference, setReference] = useState<Reference | null>(config.reference ?? null);
  const [media, setMedia] = useState<HTMLImageElement | HTMLVideoElement | null>(null);
  const [mediaError, setMediaError] = useState('');

  useEffect(() => {
    if (!reference) {
      setMedia(null);
      return;
    }
    if (reference.type === 'video') {
      const video = document.createElement('video');
      video.src = reference.url;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.play().catch(() => undefined);
      setMedia(video);
      return () => video.pause();
    }
    const image = new Image();
    image.onload = () => setMedia(image);
    image.src = reference.url;
  }, [reference]);

  useEffect(() => () => {
    if (reference?.url.startsWith('blob:')) URL.revokeObjectURL(reference.url);
  }, [reference]);

  const pickerUrl = reference?.type === 'image' ? reference.url : reference ? '' : (template.media && template.media.defaultImage) || '';

  const chooseFile = (file: File) => {
    if (!/^(image|video)\//.test(file.type)) return setMediaError('Choose an image or a video file.');
    if (file.size > 200 * 1024 * 1024) return setMediaError('That file is larger than 200 MB.');
    setMediaError('');
    setReference({ name: file.name, type: file.type.startsWith('video/') ? 'video' : 'image', url: URL.createObjectURL(file) });
  };

  const exportMp4 = (onProgress: (p: number) => void) => {
    const width = aspect === '16:9' ? 1920 : 1080;
    const height = aspect === '16:9' ? 1080 : 1920;
    const current = media;
    return exportCanvasMp4({
      width,
      height,
      frames: FRAMES,
      fps: FPS,
      onProgress,
      beforeFrame:
        current instanceof HTMLVideoElement && current.duration
          ? (frame) => seekVideo(current, Math.min((frame / FPS) % current.duration, Math.max(0, current.duration - 0.04)))
          : undefined,
      draw: (context, frame) => drawMotionFrame(context, width, height, frame, onScreen, styled, current),
    }).finally(() => {
      if (current instanceof HTMLVideoElement) current.play().catch(() => undefined);
    });
  };

  return (
    <EditorShell
      templateName={template.name}
      category={template.category}
      aspect={aspect}
      onAspectChange={setAspect}
      durationFrames={FRAMES}
      fps={FPS}
      fileName={`${template.id}-${aspect.replace(':', 'x')}.mp4`}
      onBack={onBack}
      onExport={exportMp4}
      renderStage={(frame) => <CanvasStage frame={frame} aspect={aspect} text={onScreen} template={styled} media={media} />}
      inspector={
        <>
          <InspectorSection
            title="Text"
            aside={
              edited ? (
                <button type="button" className="ed-link" onClick={resetText}>
                  Reset
                </button>
              ) : undefined
            }
          >
            {fields ? (
              fields.map((field, i) =>
                field.kind === 'choice' && field.options ? (
                  <ChoiceField
                    key={field.label}
                    label={field.label}
                    hint={field.hint}
                    value={values[i] || field.options[0]}
                    onChange={(value) => setValue(i, value)}
                    options={field.options.map((option) => ({ value: option, label: option }))}
                  />
                ) : (
                <TextField
                  key={field.label}
                  label={field.label}
                  hint={field.hint}
                  value={values[i] ?? ''}
                  onChange={(value) => setValue(i, value)}
                  placeholder={field.placeholder}
                  maxLength={field.maxLength}
                  multiline={field.multiline}
                />
                ),
              )
            ) : (
              <TextField label="On-screen text" hint={template.textHint} value={text} onChange={setText} placeholder={defaultText} multiline />
            )}
          </InspectorSection>
          {template.palettes && template.palettes.length > 1 && (
            <InspectorSection title="Colour">
              <ChoiceField
                label="Style"
                variant="chips"
                value={paletteName}
                onChange={setPaletteName}
                options={template.palettes.map((item) => ({ value: item.name, label: item.name, swatch: paletteSwatch(item) }))}
              />
            </InspectorSection>
          )}
          {template.media !== false && (
          <InspectorSection title="Media">
            <MediaField
              label={template.media?.label ?? 'Background or cover'}
              hint={mediaError || (template.media?.hint ?? 'Image or video. Used where the template supports it.')}
              accept="image/*,video/*"
              previewUrl={reference?.url}
              previewKind={reference?.type}
              fileName={reference?.name}
              onFile={chooseFile}
              onClear={() => setReference(null)}
            />
            {pickerUrl && template.media && template.media.pick && (
              <PointPicker
                label={template.media.pick === 'circle' ? 'Circle target' : 'Focus point'}
                hint={
                  template.media.pick === 'circle'
                    ? 'Tap or drag on the photo. The circle, arrow and camera push all follow this spot.'
                    : 'Tap the part of the photo that must stay in frame when the crop changes.'
                }
                imageUrl={pickerUrl}
                point={focus}
                ring={template.media.pick === 'circle' ? focusSize : undefined}
                onChange={setFocus}
              />
            )}
            {template.media?.pick === 'circle' && (
              <RangeField label="Circle size" value={focusSize} min={0.06} max={0.34} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={setFocusSize} />
            )}
            {(reference || template.media?.defaultImage) && (
              <RangeField
                label={`Photo zoom (${aspect})`}
                hint="Set separately for 16:9 and 9:16."
                value={photoZoom}
                min={1}
                max={2.5}
                step={0.05}
                format={(v) => `${v.toFixed(2)}×`}
                onChange={(value) => setZoomByAspect((current) => ({ ...current, [aspect]: value }))}
              />
            )}
          </InspectorSection>
          )}
          <InspectorSection title="About">
            <p className="ed-about">{template.description}</p>
            <p className="ed-meta">
              {template.mood} · {FRAMES / FPS}s · {FPS} fps
            </p>
          </InspectorSection>
        </>
      }
    />
  );
}
